"""
Jetson <-> MCU 시리얼 링크. 양방향 모두 "JSON 한 줄 + \\n" (UTF-8, 115200 8N1 기본).

Jetson -> MCU  (MCU_TARGET_HZ 주기, 기본 10Hz)
  {"type":"target","found":true,"track_id":3,"species":"sea_urchin","dist_cm":42.1,"yaw_deg":-5.3,"conf":0.91,"lost_ms":0,"ts":1760834100000}
  {"type":"target","found":false,"ts":1760834100000}
  track_id 는 수거(collection) 전까지 같은 개체면 그대로다 (tracker.py). lost_ms > 0 이면 지금 안 보여서 마지막 값을 유지 중
  {"type":"grip","action":"close","species":"sea_urchin","ts":1760834100000}
  그리퍼 영역 판정(grip.py) 시 1회. Pi 가 서보로 담고 원위치한 뒤 collection 을 보낸다

MCU -> Jetson
  {"type":"state","depth_m":2.35,"q":{"w":0.99,"x":0.01,"y":-0.02,"z":0.04},"rc":"forward"}   # 2Hz 이상 권장
  {"type":"collection","species":"starfish"}   # 수거 완료 시 1회. species 생략 시 마지막 grip/target 종을 사용
  {"type":"collection","manual":true}          # RC 수동 올림 → 내림으로 수거했을 때
  {"type":"manual","action":"up"|"down"}       # RC 수동 조작 시작 (수동이 자동보다 우선)
  {"type":"grip_abort","reason":"busy"|"manual"}   # grip 을 거절했거나 수동 내림으로 자동을 취소함 (collection 안 옴)
  {"type":"log","msg":"..."}                    # 선택. 그대로 로그에 남김
  collection/manual/grip_abort 는 events 큐로 넘긴다 (main.py 가 처리)

알 수 없는 줄은 WARN 로그만 남기고 무시한다. MCU_PORT=fake 면 가짜 MCU 로 동작한다 (로컬 테스트용).

MCU_PORT 형식
  /dev/ttyUSB0            시리얼 (USB)
  tcp://192.168.100.50:9000   이더넷. 로봇 Pi 가 TCP 서버로 대기하고 Jetson 이 접속한다 (pi/robot_server.py)
  fake                    가짜 MCU
"""
import json
import logging
import math
import queue
import socket
import threading
import time
from typing import Optional

log = logging.getLogger("mcu")

STATE_STALE_SEC = 2.0   # 이 시간 넘게 state 가 안 오면 depth/q 를 null 로 보고


class _TcpLine:
    """serial.Serial 과 같은 readline()/write()/close() 를 가진 TCP 클라이언트 (이더넷 MCU 용)."""

    def __init__(self, host: str, port: int, timeout: float = 1.0):
        self._sock = socket.create_connection((host, port), timeout=5)
        self._sock.settimeout(timeout)
        self._buf = b""

    def readline(self) -> bytes:
        while b"\n" not in self._buf:
            try:
                chunk = self._sock.recv(4096)
            except socket.timeout:
                return b""          # 시리얼 timeout 과 동일하게 빈 바이트
            if not chunk:
                raise ConnectionError("MCU TCP 연결 종료")
            self._buf += chunk
        line, _, self._buf = self._buf.partition(b"\n")
        return line + b"\n"

    def write(self, data: bytes):
        self._sock.sendall(data)

    def close(self):
        self._sock.close()


class McuLink:
    def __init__(self, port: str, baud: int = 115200):
        self.port, self.baud = port, baud
        self._ser = None
        self._lock = threading.Lock()
        self._state = {"depth_m": None, "q": None, "rc": None}
        self._state_ts = 0.0
        self.events: "queue.Queue[dict]" = queue.Queue()   # collection 이벤트
        self._stop = threading.Event()
        self._fake = port.lower() == "fake"
        self._last_target_species: Optional[str] = None

    # ---------- 연결 ----------
    def start(self):
        if self._fake:
            threading.Thread(target=self._fake_loop, daemon=True, name="mcu-fake").start()
            log.warning("가짜 MCU 모드 (MCU_PORT=fake)")
            return
        threading.Thread(target=self._reader, daemon=True, name="mcu-reader").start()

    def stop(self):
        self._stop.set()
        if self._ser:
            try:
                self._ser.close()
            except Exception:
                pass

    def _connect_once(self):
        if self.port.startswith("tcp://"):
            host, _, port = self.port[len("tcp://"):].rpartition(":")
            self._ser = _TcpLine(host, int(port))
            log.info("MCU TCP 연결: %s", self.port)
        else:
            import serial  # pyserial
            self._ser = serial.Serial(self.port, self.baud, timeout=1)
            log.info("MCU 시리얼 연결: %s @ %d", self.port, self.baud)

    def _open(self):
        while not self._stop.is_set():
            try:
                self._connect_once()
                return True
            except Exception as e:
                log.warning("MCU 연결 실패 %s (%s), 3초 후 재시도", self.port, e)
                time.sleep(3)
        return False

    def _reader(self):
        if not self._open():
            return
        buf = b""
        while not self._stop.is_set():
            try:
                chunk = self._ser.readline()
            except Exception as e:
                log.warning("MCU 읽기 오류 (%s), 재연결", e)
                try:
                    self._ser.close()
                except Exception:
                    pass
                if not self._open():
                    return
                continue
            if not chunk:
                continue
            buf += chunk
            if not buf.endswith(b"\n"):
                continue
            line, buf = buf.strip(), b""
            if line:
                self._handle_line(line)

    # ---------- 수신 ----------
    def _handle_line(self, line: bytes):
        try:
            msg = json.loads(line.decode("utf-8", errors="replace"))
        except ValueError:
            log.warning("MCU 비JSON 수신: %r", line[:120])
            return
        t = msg.get("type")
        if t == "state":
            with self._lock:
                self._state = {"depth_m": msg.get("depth_m"), "q": msg.get("q"), "rc": msg.get("rc")}
                self._state_ts = time.time()
        elif t == "collection":
            msg.setdefault("species", self._last_target_species)
            msg["recv_ts"] = time.time()
            self.events.put(msg)
            log.info("MCU 수거 이벤트: %s", msg)
        elif t in ("manual", "grip_abort"):
            msg["recv_ts"] = time.time()
            self.events.put(msg)
            log.info("MCU %s: %s", t, msg)
        elif t == "log":
            log.info("MCU: %s", msg.get("msg"))
        else:
            log.warning("MCU 알 수 없는 메시지: %s", msg)

    def state(self) -> dict:
        """robot/state 용 최신 센서값. 오래됐으면 depth/q 는 None."""
        with self._lock:
            fresh = (time.time() - self._state_ts) < STATE_STALE_SEC
            s = dict(self._state)
        if not fresh:
            s["depth_m"], s["q"] = None, None
        if s.get("q") is None:
            s["q"] = {"w": None, "x": None, "y": None, "z": None}
        if s.get("rc") is None:
            s["rc"] = "unknown"
        return s

    # ---------- 송신 ----------
    def send_target(self, target: Optional[dict]):
        """target: {track_id, species, dist_cm, yaw_deg, conf, lost_ms} 또는 None(미탐지)."""
        if target:
            self._last_target_species = target["species"]
            msg = {"type": "target", "found": True, **target, "ts": int(time.time() * 1000)}
        else:
            msg = {"type": "target", "found": False, "ts": int(time.time() * 1000)}
        self._write(msg)

    def send_grip(self, species: str):
        """그리퍼 close 1회. Pi 가 담기 → 복귀를 마치면 collection 이 돌아온다."""
        self._last_target_species = species
        self._write({"type": "grip", "action": "close", "species": species, "ts": int(time.time() * 1000)})
        log.info("→Pi grip close (%s)", species)

    def _write(self, obj: dict):
        line = (json.dumps(obj, separators=(",", ":")) + "\n").encode("utf-8")
        if self._fake:
            log.debug("→MCU %s", line.strip().decode())
            if obj["type"] == "grip":   # 서보 동작(3+1+3초) 후 수거 완료를 흉내
                threading.Timer(7.0, self._handle_line,
                                args=(json.dumps({"type": "collection", "species": obj["species"]}).encode(),)).start()
            return
        if self._ser is None:
            return
        try:
            self._ser.write(line)
        except Exception as e:
            log.warning("MCU 쓰기 오류: %s", e)

    # ---------- 가짜 MCU ----------
    def _fake_loop(self):
        # 수거 이벤트는 send_grip() 이 흉내낸다
        t0 = time.time()
        while not self._stop.is_set():
            t = time.time() - t0
            self._handle_line(json.dumps({
                "type": "state", "depth_m": round(2.0 + 0.3 * math.sin(t / 5), 3),
                "q": {"w": 0.999, "x": 0.01, "y": round(0.02 * math.sin(t), 4), "z": 0.0},
                "rc": "forward" if int(t) % 10 < 7 else "stop"}).encode())
            time.sleep(0.5)
