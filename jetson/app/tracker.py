"""
타깃 고정(lock) 추적. 한 번 고른 개체를 수거(MCU collection)할 때까지 놓지 않는다.

  1. 잠금 없음   : 거리 계산 가능한 개체 중 가장 가까운 것을 잠근다 (track_id 새로 발급)
  2. 잠금 중     : 매 프레임 직전 박스와 IoU 가 가장 큰 박스를 같은 개체로 본다.
                  IoU 로 못 찾으면 중심 거리(직전 박스 크기 x TRACK_GATE 이내)로 다시 찾는다.
                  더 가까운 다른 개체가 나타나도 바꾸지 않는다.
  3. 놓침        : TRACK_HOLD_SEC 동안은 마지막 값을 계속 보낸다 (lost_ms > 0). 그리퍼에 가리거나 한두 프레임 미탐 대비
                  그 뒤 TRACK_RELEASE_SEC 까지는 found:false 를 보내되 잠금은 유지해서 다시 보이면 같은 개체로 이어간다
  4. 해제        : release() (MCU 수거 완료) 또는 TRACK_RELEASE_SEC 초과 → 1 로
"""
import logging
import math
import time
from typing import Optional

log = logging.getLogger("tracker")


def iou(a, b) -> float:
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


class TargetTracker:
    def __init__(self, geo, species_map: dict, hold_sec: float = 1.0, release_sec: float = 3.0,
                 iou_min: float = 0.2, gate: float = 1.5):
        self.geo, self.species_map = geo, species_map
        self.hold_sec, self.release_sec, self.iou_min, self.gate = hold_sec, release_sec, iou_min, gate
        self._next_id = 1
        self.track_id = None     # 잠긴 개체 id, None 이면 잠금 없음
        self._box = None         # 마지막으로 본 박스
        self._target = None      # 마지막으로 보낸 target dict
        self._det = None
        self._seen_ts = 0.0

    def release(self, reason: str = ""):
        if self.track_id is not None:
            log.info("타깃 #%d 잠금 해제 (%s)", self.track_id, reason)
        self.track_id = self._box = self._target = self._det = None

    def _match(self, dets):
        """잠긴 개체와 같은 박스를 찾는다. 클래스는 프레임마다 흔들릴 수 있어 위치로만 판단한다."""
        best, best_iou = None, self.iou_min
        for d in dets:
            v = iou(self._box, d.xyxy)
            if v >= best_iou:
                best, best_iou = d, v
        if best is not None:
            return best
        # 추론이 수 fps 라 로봇이 움직이면 IoU 가 0 이 될 수 있다 → 중심 거리로 한 번 더
        x0, y0, x1, y1 = self._box
        cx, cy, limit = (x0 + x1) / 2, (y0 + y1) / 2, self.gate * max(x1 - x0, y1 - y0)
        best_d = limit
        for d in dets:
            dc = math.hypot(d.center[0] - cx, d.center[1] - cy)
            if dc <= best_d:
                best, best_d = d, dc
        return best

    def update(self, dets, now: Optional[float] = None):
        """→ (target dict | None, Detection | None). target 은 MCU 로 보낼 값."""
        now = time.monotonic() if now is None else now
        if self.track_id is not None and now - self._seen_ts > self.release_sec:
            self.release(f"{self.release_sec:.0f}초간 미검출")

        if self.track_id is None:
            best = None
            for d in dets:
                m = self.geo.measure(d.xyxy)
                if m is not None and (best is None or m["dist_cm"] < best[1]["dist_cm"]):
                    best = (d, m)
            if best is None:
                return None, None
            self.track_id, self._next_id = self._next_id, self._next_id + 1
            log.info("타깃 #%d 잠금: %s %.1fcm", self.track_id, best[0].name, best[1]["dist_cm"])
            return self._accept(*best, now)

        d = self._match(dets)
        m = self.geo.measure(d.xyxy) if d is not None else None
        if m is not None:
            return self._accept(d, m, now)
        lost = now - self._seen_ts
        if lost <= self.hold_sec:
            return dict(self._target, lost_ms=int(lost * 1000)), self._det
        return None, None

    def _accept(self, d, m, now):
        self._box, self._det, self._seen_ts = d.xyxy, d, now
        self._target = {"track_id": self.track_id, "species": self.species_map.get(d.name, d.name),
                        "dist_cm": m["dist_cm"], "yaw_deg": m["yaw_deg"], "conf": round(d.conf, 3), "lost_ms": 0}
        return self._target, d
