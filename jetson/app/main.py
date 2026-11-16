"""
Jetson 런타임 메인 루프: 카메라 → Detector → Geometry → MCU(target) / 그리퍼 판정(grip) / MQTT(heartbeat, state, collection) / 이미지 업로드.

    python3 app/main.py                      # 설정은 환경변수(.env)
    SOURCE=path/to/imgs MCU_PORT=fake MQTT_DRY_RUN=1 python3 app/main.py   # 로컬 테스트

스레드 구성
  main        : 프레임 읽기 → 탐지 → 타깃 잠금 추적 → 거리/각도 → MCU 로 target 송신 (MCU_TARGET_HZ 로 제한)
                그리퍼 영역에 N프레임 연속이면 그 프레임을 보관하고 Pi 로 grip → Pi 의 collection 수신 시 보관 사진 업로드
  scheduler   : heartbeat 1s, state 0.5s 발행 (추론이 느려도 주기가 흔들리지 않게 분리)
  mcu-reader  : MCU 시리얼 수신 (state 캐시, collection 이벤트 큐)
  uploader    : 수거 이미지 HTTPS 업로드
  overlay     : 박스를 그린 영상을 HW 인코딩해 UDP 로 송출 (OVERLAY_ENABLE=1, relay-bottom 이 미디어 서버 robot-bottom 으로 중계)
"""
import glob
import logging
import os
import signal
import sys
import threading
import time
from pathlib import Path

import cv2

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import Config                       # noqa: E402
from detector import Detector, Detection, parse_class_conf   # noqa: E402
from geometry import GroundPlaneGeometry        # noqa: E402
from grip import GripController, GripZone, load_roi   # noqa: E402
from mcu_link import McuLink                    # noqa: E402
from overlay import OverlayStreamer, draw       # noqa: E402
from publisher import RobotPublisher            # noqa: E402
from tracker import TargetTracker               # noqa: E402
from uploader import ImageUploader              # noqa: E402

log = logging.getLogger("main")

# 모델 클래스 → 명세 species 값
SPECIES = {"Asterias_amurensis": "starfish", "Heliocidaris_crassispina": "sea_urchin", "Hemicentrotus": "sea_urchin"}


# ---------- 영상 소스 ----------
class FrameSource:
    """udp:// tcp:// rtsp:// 스트림, 웹캠 번호, 동영상 파일, 이미지 폴더(테스트) 를 같은 인터페이스로."""

    def __init__(self, source: str):
        self.images = None
        self.on_frame = None   # 새 프레임마다 호출 (박스 영상 송출용)
        if os.path.isdir(source):
            self.images = sorted(glob.glob(os.path.join(source, "*.jpg")) + glob.glob(os.path.join(source, "*.png")))
            self.i = 0
            log.info("이미지 폴더 소스: %d장 (반복)", len(self.images))
            return
        src = int(source) if source.isdigit() else source
        # ffplay 식 수신 표기 udp://@:5000 은 OpenCV 빌드에 따라 못 여는 경우가 있어 0.0.0.0 으로 통일
        if isinstance(src, str) and src.startswith("udp://@"):
            src = "udp://0.0.0.0" + src[len("udp://@"):]
        # 네트워크 H.264 스트림은 FFMPEG 백엔드 + 저지연 옵션
        self.stream = isinstance(src, str) and src.startswith(("tcp://", "rtsp://", "udp://"))
        if self.stream:
            # probesize 를 너무 줄이면 mpegts(UDP) 스트림의 SPS/PPS 를 못 찾아 열리지 않는다
            os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS",
                                  "fflags;nobuffer|flags;low_delay|probesize;500000|analyzeduration;1000000")
            if src.startswith("udp://") and "?" not in src:
                # 수신 FIFO(188바이트 패킷 단위)는 4Mbps 기준 약 2초 분량만. 디코딩이 밀리면 크게 잡은 FIFO 에
                # 영상이 쌓여 지연이 계속 늘어나므로, 넘치면 버리고(overrun_nonfatal) 최신 영상으로 따라잡는다
                src += "?fifo_size=5000&overrun_nonfatal=1"
        self.source = src
        self._open()
        if self.stream:
            # 추론(수 fps)이 스트림(15fps)보다 느리면 디코더가 밀려 UDP 패킷이 버려지고 회색/깨진 화면이 된다.
            # 디코딩은 별도 스레드가 쉬지 않고 돌리고, 추론은 항상 가장 최신 프레임만 가져간다.
            self._lock = threading.Lock()
            self._latest = None
            self._seq = 0
            self._stop = threading.Event()
            threading.Thread(target=self._pump, daemon=True, name="frame-pump").start()

    def _open(self):
        self.cap = cv2.VideoCapture(self.source, cv2.CAP_FFMPEG) if self.stream else cv2.VideoCapture(self.source)

    def _pump(self):
        while not self._stop.is_set():
            ok, f = self.cap.read()
            if not ok:
                log.warning("프레임 읽기 실패 → 2초 후 재연결 %s", self.source)
                time.sleep(2)
                self.cap.release(); self._open()
                continue
            with self._lock:
                self._latest, self._seq = f, self._seq + 1
            if self.on_frame:
                self.on_frame(f)

    def read(self):
        if self.images is not None:
            if not self.images:
                return False, None
            f = cv2.imread(self.images[self.i % len(self.images)]); self.i += 1
            time.sleep(0.05)
            if f is not None and self.on_frame:
                self.on_frame(f)
            return f is not None, f
        if not self.stream:
            ok, f = self.cap.read()
            if ok and self.on_frame:
                self.on_frame(f)
            return ok, f
        # 새 프레임이 올 때까지 짧게 대기 (최대 2초), 같은 프레임을 두 번 추론하지 않는다
        last = getattr(self, "_last_seq", 0)
        for _ in range(200):
            with self._lock:
                if self._seq != last:
                    self._last_seq = self._seq
                    return True, self._latest
            time.sleep(0.01)
        return False, None

    def latest(self):
        """가장 최근 프레임 (없으면 None). 기다리지 않는다. 정면 카메라처럼 매 프레임 추론하지 않는 소스용."""
        if self.images is not None or not self.stream:
            ok, f = self.read()
            return f if ok else None
        with self._lock:
            return self._latest

    def release(self):
        if self.images is not None:
            return
        if self.stream:
            self._stop.set()
        self.cap.release()


# ---------- 주기 발행 ----------
def scheduler(pub: RobotPublisher, mcu: McuLink, cfg: Config, stop: threading.Event):
    next_hb = next_st = time.monotonic()
    while not stop.is_set():
        now = time.monotonic()
        if now >= next_hb:
            pub.heartbeat(); next_hb += cfg.heartbeat_period
        if now >= next_st:
            s = mcu.state(); pub.state(s["depth_m"], s["q"], s["rc"]); next_st += cfg.state_period
        time.sleep(max(0.0, min(next_hb, next_st) - time.monotonic()))



def main():
    cfg = Config()
    logging.basicConfig(level=cfg.log_level, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")
    log.info("source=%s weights=%s mcu=%s mqtt=%s:%d dry_run=%s", cfg.source, cfg.weights, cfg.mcu_port,
             cfg.mqtt_host, cfg.mqtt_port, cfg.mqtt_dry_run)

    stop = threading.Event()
    signal.signal(signal.SIGTERM, lambda *_: stop.set())
    signal.signal(signal.SIGINT, lambda *_: stop.set())

    src = FrameSource(cfg.source)
    # 정면 카메라: 추론하지 않고 디코딩만 계속 돌려 최신 프레임을 들고 있다가 수거 사진(front_image)에 쓴다
    front_src = None
    if cfg.front_source:
        front_src = FrameSource(cfg.front_source)
        log.info("정면 카메라 소스 %s (수거 사진용)", cfg.front_source)
    else:
        log.warning("FRONT_SOURCE 없음 → 수거 사진의 front_image 에 하단 사진을 대신 보냄")
    ok, frame = src.read()
    while not ok and not stop.is_set():
        log.warning("첫 프레임 대기 중...")
        ok, frame = src.read()
    if stop.is_set():
        return
    H, W = frame.shape[:2]
    log.info("프레임 %dx%d", W, H)

    det = Detector(cfg.weights, imgsz=cfg.imgsz, conf=cfg.conf, device=cfg.device,
                   class_conf=parse_class_conf(cfg.class_conf))
    log.info("임계값 기본 %.2f, 클래스별 %s", cfg.conf, det.class_conf)
    geo = GroundPlaneGeometry(cfg.calib_dir, cfg.calib_name, (W, H), cfg.cam_height_cm, cfg.cam_alpha_deg, cfg.cam_hfov_deg,
                              cfg.cam_vfov_deg)
    tracker = TargetTracker(geo, SPECIES, hold_sec=cfg.track_hold_sec, release_sec=cfg.track_release_sec)
    mcu = McuLink(cfg.mcu_port, cfg.mcu_baud); mcu.start()
    pub = RobotPublisher(cfg); pub.start()
    up = ImageUploader(cfg.image_api_url, cfg.robot_api_key)
    threading.Thread(target=scheduler, args=(pub, mcu, cfg, stop), daemon=True, name="scheduler").start()
    grip = None
    roi = load_roi(cfg.grip_roi)
    if roi:
        grip = GripController(GripZone(roi, (W, H)), SPECIES, species=cfg.grip_species.split(","),
                              min_overlap=cfg.grip_min_overlap, confirm_frames=cfg.grip_confirm_frames,
                              timeout_sec=cfg.grip_timeout_sec, cooldown_sec=cfg.grip_cooldown_sec)
        log.info("그리퍼 영역 %s (overlap>=%.2f, %d프레임 연속)", roi, cfg.grip_min_overlap, cfg.grip_confirm_frames)
    else:
        log.warning("그리퍼 영역 없음 (GRIP_ROI=%s) → grip 판정 끔", cfg.grip_roi)
    overlay = None
    if cfg.overlay_enable:
        overlay = OverlayStreamer((W, H), SPECIES, host=cfg.overlay_host, port=cfg.overlay_port, fps=cfg.overlay_fps,
                                  bitrate=cfg.overlay_bitrate, encoder=cfg.overlay_encoder,
                                  idr_interval=cfg.overlay_idr_interval)
        overlay.frame(frame)
        src.on_frame = overlay.frame
        overlay.start()

    target_period = 1.0 / cfg.mcu_target_hz
    last_target_send = 0.0
    n, t_fps = 0, time.monotonic()
    last_frame = frame
    try:
        while not stop.is_set():
            ok, frame = src.read()
            if not ok:
                continue
            last_frame = frame
            dets = det.detect(frame)
            target = tracker.update(dets)
            if target[0] is None:
                target = None
            if grip:
                grip_species = grip.update(dets, frame, front=front_src.latest() if front_src else None)
                if grip_species:
                    mcu.send_grip(grip_species)
            if overlay:
                overlay.update(dets, target, grip)

            now = time.monotonic()
            if now - last_target_send >= target_period:
                mcu.send_target(target[0] if target else None)
                last_target_send = now

            # Pi 수거 완료 → MQTT collection (QoS1) + 이미지 업로드 (비동기)
            # 사진은 그리퍼가 가리기 전, 영역 판정(또는 수동 올림) 순간의 하단 프레임 + 같은 순간의 정면 프레임.
            # 보관 사진이 없으면 최신 프레임. 정면이 끝내 없으면 uploader 가 하단 사진으로 대신 채운다 (서버는 두 장 필수)
            # manual up: 자동 판정 멈추고 사진 보관 / grip_abort: Pi 가 grip 을 안 하므로 대기 해제
            while not mcu.events.empty():
                ev = mcu.events.get_nowait()
                if ev["type"] == "manual":
                    if grip and ev.get("action") == "up":
                        grip.manual(frame, target[0]["species"] if target else None,
                                    front=front_src.latest() if front_src else None)
                    continue
                if ev["type"] == "grip_abort":
                    if grip:
                        grip.cancel()
                    continue
                snap = grip.done() if grip else None
                species = (snap[0] if snap else None) or ev.get("species") or "starfish"
                event_id = pub.collection(species, mcu.state()["depth_m"])
                bottom = snap[1] if snap else last_frame
                front = snap[2] if snap and snap[2] is not None else (front_src.latest() if front_src else None)
                up.submit(event_id, bottom, front)
                tracker.release("수거 완료")   # 다음 프레임부터 가장 가까운 개체를 새로 잠근다

            n += 1
            if n % 100 == 0:
                fps = 100 / (time.monotonic() - t_fps); t_fps = time.monotonic()
                log.info("%.1f FPS  dets=%d  target=%s  mqtt=%s", fps, len(dets),
                         target[0] if target else None, "up" if pub.connected.is_set() or cfg.mqtt_dry_run else "DOWN")
            if cfg.show:
                cv2.imshow("allblue", draw(frame.copy(), dets, target, SPECIES, grip))
                if cv2.waitKey(1) & 0xFF in (27, ord("q")):
                    break
    finally:
        stop.set()
        src.release(); mcu.stop(); pub.stop()
        if front_src:
            front_src.release()
        if overlay:
            overlay.stop()
        if cfg.show:
            cv2.destroyAllWindows()
        log.info("종료")


if __name__ == "__main__":
    main()
