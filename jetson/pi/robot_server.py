"""
로봇 Pi(Pi 4) TCP 서버 + SG90 그리퍼 구동. Jetson 의 McuLink(MCU_PORT=tcp://<이 Pi IP>:9000) 가 접속한다.
로봇 주행은 사람이 조종하므로 여기서는 그리퍼만 다룬다.

    sudo python3 robot_server.py              # 0.0.0.0:9000 대기 (install_robot_server.sh 가 서비스로 등록)
    sudo python3 robot_server.py --test       # 서보 시퀀스 1회만 (배선/각도 확인)
    sudo python3 robot_server.py --angle 90   # 해당 각도로 이동 후 종료

받는 것 (JSON 한 줄 + \\n)
  {"type":"grip","action":"close","species":"sea_urchin","ts":...}
      → 0° 에서 135° 까지 3초 동안 연속 회전(담기) → 1초 정지 → 3초 동안 0° 로 복귀
      → {"type":"collection","species":"sea_urchin"} 송신. 동작 중 들어온 grip 은 무시
  {"type":"target",...}   10Hz 로 오지만 주행은 사람이 하므로 무시

서보: GPIO18(물리 12번 핀) 하드웨어 PWM, sysfs(/sys/class/pwm). /boot/firmware/config.txt 에 dtoverlay=pwm,pin=18,func=2 필요.
  소프트웨어 PWM(RPi.GPIO)은 지터로 서보가 떨려서 쓰지 않는다.
  각도 → 펄스폭은 아두이노 Servo 라이브러리 기본값(0°=544us, 180°=2400us)과 같게 맞췄다.
  SG90 전원은 외부 5V (Pi 5V 핀 X), GND 는 Pi 와 공통.
설정은 환경변수 (/etc/robot-server.env): ROBOT_PORT, SERVO_PWMCHIP, SERVO_PWM_CHANNEL, SERVO_MIN_US, SERVO_MAX_US,
  GRIP_HOME_DEG, GRIP_SCOOP_DEG, GRIP_MOVE_SEC, GRIP_HOLD_SEC
"""
import argparse
import json
import logging
import os
import socket
import threading
import time

log = logging.getLogger("robot")


def _env(key, default, cast=float):
    v = os.environ.get(key)
    return cast(v) if v not in (None, "") else default


PORT = _env("ROBOT_PORT", 9000, int)
PWM_CHIP = os.environ.get("SERVO_PWMCHIP", "/sys/class/pwm/pwmchip0")
PWM_CHANNEL = _env("SERVO_PWM_CHANNEL", 0, int)
MIN_US = _env("SERVO_MIN_US", 544)
MAX_US = _env("SERVO_MAX_US", 2400)
HOME_DEG = _env("GRIP_HOME_DEG", 0)
SCOOP_DEG = _env("GRIP_SCOOP_DEG", 135)
MOVE_SEC = _env("GRIP_MOVE_SEC", 3.0)
HOLD_SEC = _env("GRIP_HOLD_SEC", 1.0)


class Servo:
    """sysfs 하드웨어 PWM 50Hz. write(deg) 는 다음 PWM 주기부터 바로 반영된다."""
    PERIOD_NS = 20_000_000
    STEP_SEC = 0.02   # 서보 갱신 주기(20ms)마다 목표 각도를 조금씩 옮겨 끊김 없이 돈다

    def __init__(self, chip=PWM_CHIP, channel=PWM_CHANNEL):
        self.dir = f"{chip}/pwm{channel}"
        if not os.path.isdir(self.dir):
            if not os.path.isdir(chip):
                raise SystemExit(f"{chip} 없음: config.txt 에 dtoverlay=pwm,pin=18,func=2 추가 후 재부팅")
            self._put(f"{chip}/export", channel)
        # export 직후에는 udev 가 권한을 잡기 전이라 잠깐 쓰기가 실패할 수 있다
        for _ in range(50):
            try:
                self._put(f"{self.dir}/period", self.PERIOD_NS)
                break
            except OSError:
                time.sleep(0.05)
        else:
            raise SystemExit(f"{self.dir}/period 쓰기 실패 (root 로 실행했는지 확인)")
        self.deg = None
        self.write(HOME_DEG)
        self._put(f"{self.dir}/enable", 1)
        log.info("서보 준비: %s, %.0f°", self.dir, HOME_DEG)

    @staticmethod
    def _put(path, value):
        with open(path, "w") as f:
            f.write(str(value))

    def write(self, deg: float):
        deg = min(180.0, max(0.0, deg))
        us = MIN_US + (MAX_US - MIN_US) * deg / 180.0
        self._put(f"{self.dir}/duty_cycle", int(us * 1000))
        self.deg = deg

    def sweep(self, to_deg: float, sec: float):
        """현재 각도에서 to_deg 까지 sec 초 동안 일정 속도로 연속 이동."""
        start, steps = self.deg, max(1, round(sec / self.STEP_SEC))
        t0 = time.monotonic()
        for i in range(1, steps + 1):
            self.write(start + (to_deg - start) * i / steps)
            delay = t0 + i * self.STEP_SEC - time.monotonic()
            if delay > 0:
                time.sleep(delay)


class Gripper:
    def __init__(self, servo: Servo):
        self.servo = servo
        self._busy = threading.Lock()

    def run(self, species, on_done=None):
        """담기 → 정지 → 복귀. 동작 중이면 False (무시)."""
        if not self._busy.acquire(blocking=False):
            log.warning("그리퍼 동작 중 → grip 무시")
            return False
        try:
            log.info("담기 %.0f° → %.0f° (%.1fs) [%s]", HOME_DEG, SCOOP_DEG, MOVE_SEC, species)
            self.servo.sweep(SCOOP_DEG, MOVE_SEC)
            time.sleep(HOLD_SEC)
            log.info("복귀 → %.0f° (%.1fs)", HOME_DEG, MOVE_SEC)
            self.servo.sweep(HOME_DEG, MOVE_SEC)
            if on_done:
                on_done({"type": "collection", "species": species})
            return True
        finally:
            self._busy.release()


class Server:
    def __init__(self, gripper: Gripper):
        self.gripper = gripper
        self._conn = None
        self._wlock = threading.Lock()

    def send(self, obj: dict):
        """지금 붙어 있는 Jetson 으로 송신. 동작 중 재접속했으면 새 연결로 간다."""
        line = (json.dumps(obj, separators=(",", ":")) + "\n").encode("utf-8")
        with self._wlock:
            if self._conn is None:
                log.warning("Jetson 미접속 → 버림: %s", obj)
                return
            try:
                self._conn.sendall(line)
                log.info("→Jetson %s", obj)
            except OSError as e:
                log.warning("송신 실패 %s: %s", e, obj)

    def handle(self, msg: dict):
        t = msg.get("type")
        if t == "grip" and msg.get("action") == "close":
            # 수신 루프를 막지 않게 별도 스레드 (시퀀스 약 7초)
            threading.Thread(target=self.gripper.run, args=(msg.get("species"), self.send),
                             daemon=True, name="grip").start()
        elif t != "target":
            log.warning("알 수 없는 메시지: %s", msg)

    def serve(self):
        srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        srv.bind(("0.0.0.0", PORT))
        srv.listen(1)
        log.info("Jetson 접속 대기 :%d", PORT)
        while True:
            conn, addr = srv.accept()
            conn.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            with self._wlock:
                old, self._conn = self._conn, conn
            if old:
                old.close()
            log.info("Jetson 접속: %s", addr)
            try:
                for line in conn.makefile("rb"):
                    try:
                        msg = json.loads(line)
                    except ValueError:
                        log.warning("비JSON 수신: %r", line[:120])
                        continue
                    self.handle(msg)
            except OSError:
                pass
            finally:
                with self._wlock:
                    if self._conn is conn:
                        self._conn = None
                conn.close()
                log.info("Jetson 연결 끊김, 재대기")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--test", action="store_true", help="그리퍼 시퀀스 1회 후 종료")
    ap.add_argument("--angle", type=float, help="이 각도로 이동 후 종료 (0~180)")
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")

    servo = Servo()
    if a.angle is not None:
        servo.sweep(a.angle, 1.0)
        time.sleep(0.5)
        return
    gripper = Gripper(servo)
    if a.test:
        gripper.run("test", lambda m: log.info("완료: %s", m))
        return
    Server(gripper).serve()


if __name__ == "__main__":
    main()
