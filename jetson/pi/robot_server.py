"""
로봇 Pi(Pi 4) TCP 서버 + SG90 그리퍼 구동. Jetson 의 McuLink(MCU_PORT=tcp://<이 Pi IP>:9000) 가 접속한다.
로봇 주행은 사람이 조종하므로 여기서는 그리퍼만 다룬다. 그리퍼는 자동(Jetson grip)과 수동(RC 조종기) 둘 다 받는다.

    sudo python3 robot_server.py              # 0.0.0.0:9000 대기 (install_robot_server.sh 가 서비스로 등록)
    sudo python3 robot_server.py --test       # 서보 시퀀스 1회만 (배선/각도 확인)
    sudo python3 robot_server.py --angle 90   # 해당 각도로 이동 후 종료
    sudo python3 robot_server.py --rc-test    # RC 펄스폭/트리거만 출력 (서보 안 움직임, RC_UP_US 등 맞출 때)

받는 것 (JSON 한 줄 + \\n)
  {"type":"grip","action":"close","species":"sea_urchin","ts":...}
      → 0° 에서 135° 까지 3초 동안 연속 회전(담기) → 1초 정지 → 3초 동안 0° 로 복귀
      → {"type":"collection","species":"sea_urchin"} 송신
      → 시작할 수 없으면(동작 중, 수동 조작 중/직후) {"type":"grip_abort","species":...,"reason":"busy"|"manual"}
  {"type":"target",...}   10Hz 로 오지만 주행은 사람이 하므로 무시

수동 (RC 수신기 그리퍼 채널 → GPIO RC_GPIO). 스틱을 위로 한 번 밀면 135°, 아래로 한 번 밀면 0° 까지 이동.
  수동이 항상 우선이다. 자동 시퀀스 중이어도 즉시 넘겨받는다.
    자동 중 위   → 수동으로 인계 (그 뒤 수동 내림으로 복귀하면 수거로 기록)
    자동 중 아래 → 자동 취소, 0° 복귀, 수거 기록 없음 → {"type":"grip_abort","reason":"manual"}
  보내는 것
    {"type":"manual","action":"up"}       수동 올림 시작 (Jetson 은 자동 판정을 멈추고 이 순간 프레임을 사진으로 보관)
    {"type":"manual","action":"down"}     수동 내림 시작
    {"type":"collection","manual":true}   수동 올림 후 0° 로 돌아왔을 때 1회 (species 는 Jetson 이 채운다)
  수동 각도가 0° 가 아니거나 마지막 수동 조작 후 AUTO_PAUSE_SEC 이내면 자동 grip 은 거절한다.

서보: GPIO18(물리 12번 핀) 하드웨어 PWM, sysfs(/sys/class/pwm). /boot/firmware/config.txt 에 dtoverlay=pwm,pin=18,func=2 필요.
  소프트웨어 PWM(RPi.GPIO)은 지터로 서보가 떨려서 쓰지 않는다.
  각도 → 펄스폭은 아두이노 Servo 라이브러리 기본값(0°=544us, 180°=2400us)과 같게 맞췄다.
  SG90 전원은 외부 5V (Pi 5V 핀 X), GND 는 Pi 와 공통.
RC: 수신기 신호선 → GPIO23(물리 16번 핀), GND 공통. 신호가 5V 인 수신기는 분압(예: 10k/20k)해서 3.3V 로 넣는다.
  펄스폭은 lgpio(python3-lgpio) 엣지 타임스탬프로 잰다. lgpio 가 없거나 핀을 못 잡으면 수동만 끄고 자동은 그대로 동작.
  수신기 failsafe 는 이 채널을 중립(1500us) 또는 무신호로 설정할 것 (위/아래 값으로 두면 신호 끊김 때 발동할 수 있다).
설정은 환경변수 (/etc/robot-server.env): ROBOT_PORT, SERVO_PWMCHIP, SERVO_PWM_CHANNEL, SERVO_MIN_US, SERVO_MAX_US,
  GRIP_HOME_DEG, GRIP_SCOOP_DEG, GRIP_MOVE_SEC, GRIP_HOLD_SEC,
  RC_GPIO(-1 이면 수동 끔), RC_GPIOCHIP, RC_UP_US, RC_DOWN_US, RC_NEUTRAL_US, RC_INVERT, RC_CONFIRM, RC_LOST_SEC,
  MANUAL_MOVE_SEC, AUTO_PAUSE_SEC
"""
import argparse
import json
import logging
import math
import os
import socket
import threading
import time

log = logging.getLogger("robot")


def _env(key, default, cast=float):
    v = os.environ.get(key)
    return cast(v) if v not in (None, "") else default


def _clamp_deg(deg):
    return min(180.0, max(0.0, float(deg)))


PORT = _env("ROBOT_PORT", 9000, int)
PWM_CHIP = os.environ.get("SERVO_PWMCHIP", "/sys/class/pwm/pwmchip0")
PWM_CHANNEL = _env("SERVO_PWM_CHANNEL", 0, int)
MIN_US = _env("SERVO_MIN_US", 544)
MAX_US = _env("SERVO_MAX_US", 2400)
HOME_DEG = _clamp_deg(_env("GRIP_HOME_DEG", 0))
SCOOP_DEG = _clamp_deg(_env("GRIP_SCOOP_DEG", 135))
MOVE_SEC = _env("GRIP_MOVE_SEC", 3.0)
HOLD_SEC = _env("GRIP_HOLD_SEC", 1.0)

RC_GPIO = _env("RC_GPIO", 23, int)
RC_GPIOCHIP = _env("RC_GPIOCHIP", 0, int)
RC_UP_US = _env("RC_UP_US", 1700)          # 이 이상이면 위
RC_DOWN_US = _env("RC_DOWN_US", 1300)      # 이 이하면 아래
RC_NEUTRAL_US = _env("RC_NEUTRAL_US", 100)  # 1500±이 값이면 중립 (재무장)
RC_INVERT = _env("RC_INVERT", 0, int)      # 1 이면 위/아래 반대
RC_CONFIRM = _env("RC_CONFIRM", 3, int)    # 같은 구간 펄스가 이만큼 연속이어야 인정 (50Hz 기준 60ms)
RC_LOST_SEC = _env("RC_LOST_SEC", 0.5)     # 이 시간 넘게 펄스가 없으면 신호 끊김 → 잠금
RC_VALID_US = (800, 2200)                  # 이 범위 밖 펄스는 노이즈로 버림
MANUAL_MOVE_SEC = _env("MANUAL_MOVE_SEC", MOVE_SEC)   # 수동으로 0°↔135° 전체를 가는 시간
AUTO_PAUSE_SEC = _env("AUTO_PAUSE_SEC", 3.0)          # 마지막 수동 조작 후 자동 grip 을 거절하는 시간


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
        deg = _clamp_deg(deg)
        us = MIN_US + (MAX_US - MIN_US) * deg / 180.0
        self._put(f"{self.dir}/duty_cycle", int(us * 1000))
        self.deg = deg

    def sweep(self, to_deg: float, sec: float):
        """현재 각도에서 to_deg 까지 sec 초 동안 일정 속도로 연속 이동. (--angle, servo_test.py 용. 서버는 Gripper 가 움직인다)"""
        start, steps = self.deg, max(1, round(sec / self.STEP_SEC))
        t0 = time.monotonic()
        for i in range(1, steps + 1):
            self.write(start + (to_deg - start) * i / steps)
            delay = t0 + i * self.STEP_SEC - time.monotonic()
            if delay > 0:
                time.sleep(delay)


class Gripper:
    """서보는 _mover 스레드 하나만 움직이고, 자동/수동은 목표 각도만 바꾼다 → 두 쪽이 동시에 서보를 건드릴 일이 없다.
    마지막에 명령한 쪽이 주인(owner)이고, 주인이 바뀔 때마다 _job 이 올라 자동 시퀀스는 자기 번호가 바뀌면 손을 뗀다.
    """

    def __init__(self, servo: Servo, notify=None):
        self.servo = servo
        self.notify = notify or (lambda m: log.info("→ %s", m))   # Pi → Jetson 송신 (Server.send)
        span = abs(SCOOP_DEG - HOME_DEG) or 1.0
        self._auto_speed = span / max(MOVE_SEC, 0.05)            # °/s
        self._manual_speed = span / max(MANUAL_MOVE_SEC, 0.05)
        self._cv = threading.Condition()
        self._target, self._speed = servo.deg, self._auto_speed
        self._owner = None          # None / "auto" / "manual"
        self._job = 0
        self._raised = False        # 수동 올림 후 아직 0° 복귀 전 → 복귀하면 수거로 기록
        self._manual_ts = -math.inf
        threading.Thread(target=self._mover, daemon=True, name="servo").start()

    # ---------- 자동 (Jetson grip) ----------
    def run(self, species):
        """담기 → 정지 → 복귀 → collection. 시작할 수 없으면 grip_abort. 수동이 끼어들면 조용히 손을 뗀다."""
        with self._cv:
            if self._owner == "auto":
                reason = "busy"
            elif (self._owner == "manual" or self.servo.deg != HOME_DEG
                  or time.monotonic() - self._manual_ts < AUTO_PAUSE_SEC):
                reason = "manual"
            else:
                reason = None
                self._job += 1
                job, self._owner = self._job, "auto"
        if reason:
            log.warning("grip 거절 (%s) [%s]", reason, species)
            self.notify({"type": "grip_abort", "species": species, "reason": reason})
            return False

        log.info("담기 %.0f° → %.0f° (%.1fs) [%s]", HOME_DEG, SCOOP_DEG, MOVE_SEC, species)
        ok = self._move(job, SCOOP_DEG) and self._hold(job, HOLD_SEC)
        if ok:
            log.info("복귀 → %.0f° (%.1fs)", HOME_DEG, MOVE_SEC)
            ok = self._move(job, HOME_DEG)
        with self._cv:
            ok = ok and self._job == job
            if ok:
                self._owner = None
        if not ok:
            log.info("자동 시퀀스 중단 [%s]", species)
            return False
        self.notify({"type": "collection", "species": species})
        return True

    def _move(self, job, deg):
        """자동 시퀀스용: 목표를 deg 로 두고 도착할 때까지 대기. 도중에 수동이 넘겨받으면 False."""
        with self._cv:
            if self._job != job:
                return False
            self._target, self._speed = deg, self._auto_speed
            self._cv.notify_all()
            limit = abs(deg - self.servo.deg) / self._speed + 2.0
            self._cv.wait_for(lambda: self._job != job or self.servo.deg == deg, timeout=limit)
            if self._job == job and self.servo.deg != deg:
                log.error("서보가 %.1f초 안에 %.0f° 에 도착 못 함 (현재 %.0f°)", limit, deg, self.servo.deg)
            return self._job == job and self.servo.deg == deg

    def _hold(self, job, sec):
        with self._cv:
            self._cv.wait_for(lambda: self._job != job, timeout=sec)
            return self._job == job

    # ---------- 수동 (RC) ----------
    def manual(self, action):
        """RC 트리거. up → SCOOP_DEG, down → HOME_DEG. 자동 중이어도 즉시 넘겨받는다."""
        to = SCOOP_DEG if action == "up" else HOME_DEG
        with self._cv:
            self._manual_ts = time.monotonic()
            prev = self._owner
            if prev != "auto" and self._target == to:
                return   # 이미 그쪽으로 가는 중이거나 도착해 있음
            self._job += 1
            self._owner = "manual"
            self._target, self._speed = to, self._manual_speed
            if action == "up":
                self._raised = True
                msg = {"type": "manual", "action": "up"}
            elif prev == "auto":
                self._raised = False   # 자동 중 내림 = 자동 취소. 수거로 치지 않는다
                msg = {"type": "grip_abort", "reason": "manual"}
            else:
                msg = {"type": "manual", "action": "down"}
            self._cv.notify_all()
        log.info("수동 %s → %.0f°%s", action, to, " (자동 중단)" if prev == "auto" else "")
        self.notify(msg)

    def _arrived(self, deg):
        """_mover 가 목표에 도착했을 때 (lock 안). 보낼 메시지 목록을 돌려준다."""
        if self._owner != "manual":
            return []
        self._manual_ts = time.monotonic()   # 자동 재개 대기는 수동 동작이 끝난 뒤부터 센다
        if deg != HOME_DEG:
            return []
        self._owner = None
        if not self._raised:
            return []
        self._raised = False
        log.info("수동 수거 완료 (0° 복귀)")
        return [{"type": "collection", "manual": True}]

    # ---------- 서보 구동 스레드 ----------
    def _mover(self):
        step = Servo.STEP_SEC
        next_t = time.monotonic()
        while True:
            msgs = []
            with self._cv:
                while self.servo.deg == self._target:
                    self._cv.wait()
                    next_t = time.monotonic()
                cur, to = self.servo.deg, self._target
                d = self._speed * step
                new = to if abs(to - cur) <= d else cur + math.copysign(d, to - cur)
                try:
                    self.servo.write(new)
                except OSError as e:
                    log.error("서보 쓰기 실패: %s", e)
                if self.servo.deg == to:
                    msgs = self._arrived(to)
                    self._cv.notify_all()
            for m in msgs:
                self.notify(m)
            next_t += step
            delay = next_t - time.monotonic()
            if delay > 0:
                time.sleep(delay)
            else:
                next_t = time.monotonic()


class RcSwitch:
    """RC 수신기 채널 펄스폭(us)을 lgpio 엣지 타임스탬프로 재서 위/아래 트리거로 바꾼다.
    위(>=RC_UP_US)/아래(<=RC_DOWN_US)가 RC_CONFIRM 펄스 연속이면 1회 발동하고, 중립(1500±RC_NEUTRAL_US)으로
    돌아와야 다시 발동한다. 시작 직후와 신호 끊김(RC_LOST_SEC) 뒤에도 중립을 먼저 봐야 동작한다
    (켜질 때 스틱이 올라가 있거나 failsafe 값으로 갑자기 움직이는 것 방지).
    """

    def __init__(self, on_action, gpio=RC_GPIO, chip=RC_GPIOCHIP):
        import lgpio
        self.on_action = on_action
        self.last_us = None
        self._lock = threading.Lock()
        self._rise = None
        self._zone, self._count = None, 0
        self._armed = False
        self._signal = False
        self._last_ok = -math.inf
        self._h = lgpio.gpiochip_open(chip)
        lgpio.gpio_claim_alert(self._h, gpio, lgpio.BOTH_EDGES)
        self._cb = lgpio.callback(self._h, gpio, lgpio.BOTH_EDGES, self._edge)
        threading.Thread(target=self._watch, daemon=True, name="rc-watch").start()
        log.info("RC 대기: gpiochip%d GPIO%d (위>=%.0fus, 아래<=%.0fus, 중립 1500±%.0fus%s)",
                 chip, gpio, RC_UP_US, RC_DOWN_US, RC_NEUTRAL_US, ", 반전" if RC_INVERT else "")

    def _edge(self, chip, gpio, level, tick):
        # tick: 커널 엣지 타임스탬프(ns). level 1=상승, 0=하강, 2=watchdog
        if level == 1:
            self._rise = tick
            return
        if level != 0 or self._rise is None:
            return
        us, self._rise = (tick - self._rise) / 1000.0, None
        if RC_VALID_US[0] <= us <= RC_VALID_US[1]:
            self._pulse(us)

    def _pulse(self, us):
        self.last_us = us
        if RC_INVERT:
            us = 3000.0 - us
        with self._lock:
            self._last_ok = time.monotonic()
            if us >= RC_UP_US:
                zone = "up"
            elif us <= RC_DOWN_US:
                zone = "down"
            elif abs(us - 1500.0) <= RC_NEUTRAL_US:
                zone = "neutral"
            else:
                return   # 경계 구간: 판정 유지
            self._count = self._count + 1 if zone == self._zone else 1
            self._zone = zone
            if self._count != RC_CONFIRM:
                return
            if zone == "neutral":
                if not self._armed:
                    self._armed = True
                    log.info("RC 중립 확인 → 수동 조작 가능")
                return
            if not self._armed:
                return
            self._armed = False
        log.info("RC %s (%.0fus)", zone, us)
        try:
            self.on_action(zone)
        except Exception:
            log.exception("수동 조작 처리 실패")

    def _watch(self):
        while True:
            time.sleep(0.1)
            with self._lock:
                lost = time.monotonic() - self._last_ok > RC_LOST_SEC
                if lost and self._signal:
                    self._signal, self._armed = False, False
                    self._zone, self._count = None, 0
                    log.warning("RC 신호 끊김 → 수동 조작 잠금 (복구 후 스틱 중립 확인 시 해제)")
                elif not lost and not self._signal:
                    self._signal = True
                    log.info("RC 신호 수신")


def start_rc(on_action):
    """RC 수동 조작 시작. 실패해도 자동 grip 은 계속 동작하도록 None 을 돌려준다."""
    if RC_GPIO < 0:
        log.info("RC 수동 조작 끔 (RC_GPIO<0)")
        return None
    try:
        return RcSwitch(on_action)
    except ImportError:
        log.error("lgpio 없음 → RC 수동 조작 끔 (sudo apt install python3-lgpio)")
    except Exception as e:
        log.error("RC 수동 조작 시작 실패 → 자동만 동작: %s", e)
    return None


class Server:
    def __init__(self, gripper: Gripper):
        self.gripper = gripper
        gripper.notify = self.send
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
            threading.Thread(target=self.gripper.run, args=(msg.get("species"),),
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
    ap.add_argument("--rc-test", action="store_true", help="RC 펄스폭/트리거만 출력 (서보 안 움직임)")
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")

    if a.rc_test:
        rc = start_rc(lambda action: log.info("트리거: %s", action))
        if rc is None:
            raise SystemExit(1)
        while True:
            time.sleep(0.5)
            log.info("펄스 %s", f"{rc.last_us:.0f}us" if rc._signal and rc.last_us else "없음 (신호 끊김)")

    servo = Servo()
    if a.angle is not None:
        servo.sweep(a.angle, 1.0)
        time.sleep(0.5)
        return
    gripper = Gripper(servo)
    if a.test:
        gripper.run("test")
        return
    server = Server(gripper)
    start_rc(gripper.manual)
    server.serve()


if __name__ == "__main__":
    main()
