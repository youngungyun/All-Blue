"""
그리퍼 영역(GripZone) 판정 → 로봇 Pi 로 grip 명령.

카메라에서 그리퍼 위치는 고정이므로 화면의 고정 사각형(ROI) 하나로 판정한다.
  SEARCH    : 대상 종(GRIP_SPECIES) 박스가 ROI 안에 GRIP_MIN_OVERLAP 이상 들어온 프레임을 센다 (빠지면 0 부터)
              GRIP_CONFIRM_FRAMES 연속이면 그 프레임을 사진으로 보관하고 close 명령 1회 → WAIT_DONE
  WAIT_DONE : Pi 가 서보 동작(담기 → 복귀)을 끝내고 collection 을 보낼 때까지 판정하지 않는다
              collection 수신 → done() 이 보관 사진을 돌려줌 → COOLDOWN
              GRIP_TIMEOUT_SEC 초과 → 사진 버리고 SEARCH
  COOLDOWN  : GRIP_COOLDOWN_SEC 동안 판정 쉼 → SEARCH

ROI 는 프레임 크기에 대한 비율(0~1) x0,y0,x1,y1. tools/set_grip_roi.py 로 만든 json 또는 GRIP_ROI 문자열.
"""
import json
import logging
import time
from pathlib import Path
from typing import Optional, Tuple

log = logging.getLogger("grip")

SEARCH, WAIT_DONE, COOLDOWN = "search", "wait_done", "cooldown"


def load_roi(spec: str) -> Optional[Tuple[float, float, float, float]]:
    """"x0,y0,x1,y1" 또는 {"roi":[x0,y0,x1,y1]} json 경로 → 비율 좌표. 없으면 None."""
    if not spec:
        return None
    p = Path(spec)
    if p.suffix == ".json":
        if not p.exists():
            return None
        vals = json.loads(p.read_text(encoding="utf-8"))["roi"]
    else:
        vals = [float(v) for v in spec.split(",")]
    x0, y0, x1, y1 = (float(v) for v in vals)
    if not (0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1):
        raise ValueError(f"GRIP_ROI 범위 오류 (0~1, x0<x1, y0<y1): {vals}")
    return x0, y0, x1, y1


class GripZone:
    def __init__(self, roi, frame_wh: Tuple[int, int]):
        w, h = frame_wh
        self.xyxy = (roi[0] * w, roi[1] * h, roi[2] * w, roi[3] * h)

    def overlap(self, box) -> float:
        """박스 면적 중 ROI 안에 들어온 비율 (0~1)."""
        rx0, ry0, rx1, ry1 = self.xyxy
        x0, y0, x1, y1 = box
        area = (x1 - x0) * (y1 - y0)
        if area <= 0:
            return 0.0
        ix = max(0.0, min(x1, rx1) - max(x0, rx0))
        iy = max(0.0, min(y1, ry1) - max(y0, ry0))
        return ix * iy / area


class GripController:
    def __init__(self, zone: GripZone, species_map: dict, species=("starfish", "sea_urchin"),
                 min_overlap: float = 0.9, confirm_frames: int = 10, timeout_sec: float = 12.0,
                 cooldown_sec: float = 1.0):
        self.zone, self.species_map, self.species = zone, species_map, set(species)
        self.min_overlap, self.confirm_frames = min_overlap, confirm_frames
        self.timeout_sec, self.cooldown_sec = timeout_sec, cooldown_sec
        self.state = SEARCH
        self.count = 0
        self._since = 0.0
        self._snapshot = None    # (species, frame)

    def update(self, dets, frame, now: Optional[float] = None):
        """→ close 명령을 보낼 종(str) 또는 None. 보낼 때 frame 복사본을 보관한다."""
        now = time.monotonic() if now is None else now
        if self.state == WAIT_DONE:
            if now - self._since > self.timeout_sec:
                log.warning("수거 완료 신호가 %.0f초 넘게 없음 → 다시 탐색", self.timeout_sec)
                self._snapshot = None
                self._enter(SEARCH, now)
            return None
        if self.state == COOLDOWN:
            if now - self._since < self.cooldown_sec:
                return None
            self._enter(SEARCH, now)

        best, best_ov = None, self.min_overlap
        for d in dets:
            sp = self.species_map.get(d.name, d.name)
            ov = self.zone.overlap(d.xyxy)
            if sp in self.species and ov >= best_ov:
                best, best_ov = (d, sp), ov
        if best is None:
            self.count = 0
            return None
        self.count += 1
        if self.count < self.confirm_frames:
            return None

        d, sp = best
        self._snapshot = (sp, frame.copy())
        self._enter(WAIT_DONE, now)
        log.info("그리퍼 영역 %d프레임 연속 (%s %.2f, overlap %.2f) → close", self.confirm_frames, sp, d.conf, best_ov)
        return sp

    def done(self, now: Optional[float] = None):
        """Pi collection 수신 시 호출 → (species, frame) 또는 None(grip 없이 들어온 collection)."""
        snap, self._snapshot = self._snapshot, None
        self._enter(COOLDOWN, time.monotonic() if now is None else now)
        return snap

    def _enter(self, state, now):
        self.state, self.count, self._since = state, 0, now
