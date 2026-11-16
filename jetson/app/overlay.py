"""
탐지 박스를 그린 영상을 H.264 로 인코딩해 UDP(mpegts) 로 내보낸다. relay-bottom 이 받아 미디어 서버(robot-bottom)로 중계.

    frame-pump(15fps) → overlay.frame()      최신 원본 프레임만 보관
    main(추론 수 fps) → overlay.update()     최신 박스만 보관
    overlay 스레드    → OVERLAY_FPS 고정 주기로 최신 프레임 + 최신 박스를 그려 gst-launch stdin 으로

컨테이너 OpenCV 가 GStreamer 없이 빌드돼 VideoWriter 로는 HW 인코더를 못 쓰므로 gst-launch-1.0 을 하위 프로세스로 띄운다.
rawvideoparse 가 프레임 수 x (1/fps) 로 타임스탬프를 찍으므로, 새 프레임이 없으면 직전 프레임을 다시 보내 고정 fps 를 유지한다.
OVERLAY_ENCODER=nv (Jetson nvv4l2h264enc) / x264 (노트북 테스트용 CPU 인코더)
"""
import logging
import subprocess
import threading
import time

import cv2

log = logging.getLogger("overlay")

STARFISH_COLOR = (0, 0, 255)
URCHIN_COLOR = (0, 200, 0)
TARGET_COLOR = (255, 128, 0)
# 그리퍼 영역: 대기 회색 / 들어오는 중 노랑 / 수거 중 빨강
GRIP_COLORS = {"idle": (160, 160, 160), "counting": (0, 220, 255), "busy": (0, 0, 255)}


def draw_grip(frame, grip):
    x0, y0, x1, y1 = map(int, grip.zone.xyxy)
    if grip.state == "search":
        key, label = ("counting", f"grip {grip.count}/{grip.confirm_frames}") if grip.count else ("idle", "grip")
    else:
        key, label = "busy", f"grip {grip.state}"
    cv2.rectangle(frame, (x0, y0), (x1, y1), GRIP_COLORS[key], 2)
    cv2.putText(frame, label, (x0 + 4, y1 - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.6, GRIP_COLORS[key], 2)


def draw(frame, dets, target, species: dict, grip=None):
    if grip is not None:
        draw_grip(frame, grip)
    for d in dets:
        x0, y0, x1, y1 = map(int, d.xyxy)
        col = STARFISH_COLOR if d.is_starfish else URCHIN_COLOR
        cv2.rectangle(frame, (x0, y0), (x1, y1), col, 2)
        cv2.putText(frame, f"{species.get(d.name, d.name)} {d.conf:.2f}", (x0, max(12, y0 - 6)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, col, 2)
    if target:
        t, d = target
        x0, y0, x1, y1 = map(int, d.xyxy)
        cv2.rectangle(frame, (x0, y0), (x1, y1), TARGET_COLOR, 3)
        cv2.putText(frame, f"#{t['track_id']} {t['dist_cm']}cm yaw {t['yaw_deg']:+}", (x0, y1 + 18),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, TARGET_COLOR, 2)
    return frame


def gst_command(w, h, fps, bitrate, host, port, encoder, idr_interval):
    if encoder == "x264":
        enc = ["x264enc", "tune=zerolatency", "speed-preset=ultrafast", f"bitrate={bitrate // 1000}",
               f"key-int-max={fps}", "!", "video/x-h264,profile=baseline"]
    else:
        # 명세 영상 규격: Baseline, CBR, 키프레임 1초, 키프레임마다 SPS/PPS
        # SPS/PPS 는 IDR 에만 붙는다. IDR 이 드물면 relay(ffmpeg)가 코덱 정보를 못 찾아 미디어 서버가 400 으로 거부한다
        enc = ["nvvidconv", "!", "video/x-raw(memory:NVMM),format=I420", "!",
               "nvv4l2h264enc", f"bitrate={bitrate}", "control-rate=1", "profile=0",
               f"iframeinterval={fps}", f"idrinterval={idr_interval}", "insert-sps-pps=true"]
    return (["gst-launch-1.0", "-q", "fdsrc", "fd=0", "!",
             "rawvideoparse", f"width={w}", f"height={h}", "format=i420", f"framerate={fps}/1", "!"]
            + enc
            + ["!", "h264parse", "config-interval=-1", "!", "mpegtsmux", "alignment=7", "!",
               "udpsink", f"host={host}", f"port={port}", "sync=false"])


class OverlayStreamer:
    def __init__(self, size, species: dict, host="127.0.0.1", port=5003, fps=30, bitrate=2_000_000,
                 encoder="nv", idr_interval=30, stale_sec=1.0):
        self.w, self.h = size
        self.species, self.fps, self.stale_sec = species, fps, stale_sec
        self.cmd = gst_command(self.w, self.h, fps, bitrate, host, port, encoder, idr_interval)
        self._lock = threading.Lock()
        self._frame = None
        self._dets, self._target, self._dets_ts = [], None, 0.0
        self._grip = None
        self._stop = threading.Event()
        self._proc = None

    def start(self):
        log.info("박스 영상 송출: %s", " ".join(self.cmd))
        threading.Thread(target=self._run, daemon=True, name="overlay").start()

    def stop(self):
        self._stop.set()
        self._kill()

    def frame(self, f):
        """원본 프레임. 그리지 않고 참조만 보관한다 (그리기는 overlay 스레드에서 복사본에)."""
        with self._lock:
            self._frame = f

    def update(self, dets, target, grip=None):
        with self._lock:
            self._dets, self._target, self._dets_ts, self._grip = dets, target, time.monotonic(), grip

    def _kill(self):
        p, self._proc = self._proc, None
        if p is not None:
            try:
                p.stdin.close()
            except Exception:
                pass
            p.kill()
            p.wait()

    def _run(self):
        period = 1.0 / self.fps
        next_t = time.monotonic()
        while not self._stop.is_set():
            if self._proc is None or self._proc.poll() is not None:
                if self._proc is not None:
                    log.warning("gst-launch 종료(rc=%s) → 2초 후 재시작", self._proc.returncode)
                    self._kill()
                    time.sleep(2)
                try:
                    self._proc = subprocess.Popen(self.cmd, stdin=subprocess.PIPE)
                except OSError as e:
                    log.error("gst-launch 실행 실패: %s → 박스 영상 송출 중단", e)
                    return
                next_t = time.monotonic()

            with self._lock:
                f, dets, target, ts, grip = self._frame, self._dets, self._target, self._dets_ts, self._grip
            if f is not None:
                img = f.copy()
                if img.shape[1] != self.w or img.shape[0] != self.h:
                    img = cv2.resize(img, (self.w, self.h))
                # 추론이 멈추면 오래된 박스가 남지 않게
                if time.monotonic() - ts <= self.stale_sec:
                    draw(img, dets, target, self.species, grip)
                elif grip is not None:
                    draw_grip(img, grip)
                try:
                    self._proc.stdin.write(cv2.cvtColor(img, cv2.COLOR_BGR2YUV_I420).tobytes())
                except (BrokenPipeError, OSError):
                    continue  # 다음 루프에서 재시작

            next_t += period
            delay = next_t - time.monotonic()
            if delay > 0:
                time.sleep(delay)
            elif delay < -1.0:
                # 1초 넘게 밀리면 따라잡지 않고 기준을 다시 잡는다 (타임스탬프가 실제 시간보다 늦어짐)
                log.warning("박스 영상 인코딩이 %.1f초 밀림", -delay)
                next_t = time.monotonic()
