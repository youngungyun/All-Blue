"""
단안 바닥 기하 거리/각도 계산.

가정: 카메라가 높이 h(cm)에서 아래로 alpha(도) 숙여 평평한 바닥을 본다.
박스 아랫변 중앙(u, v)을 접지점으로 보고,
  beta = 광축 기준 아래 방향 각 (픽셀 → 정규화 좌표 → atan)
  phi  = alpha + beta          (수평면 기준 내려다보는 각)
  Z    = h / tan(phi)          (바닥을 따라 잰 전방 거리, cm)
  yaw  = atan(x_norm)          (좌우 방위각, 오른쪽 +)
phi <= 0 이면 접지점이 수평선 위 → 거리 계산 불가(None).

캘리브레이션 파일 (ml/distance/webcam_distance_test.py 가 생성):
  <calib_dir>/<name>.npz       K(3x3), dist(1xN)
  <calib_dir>/<name>_pose.npz  h, alpha
없으면 HFOV(+VFOV) 로 K 를 근사하고 설정값 h, alpha 를 쓴다 (오차 10% 안팎).
"""
import logging
import math
from pathlib import Path
from typing import Optional, Tuple

import cv2
import numpy as np

log = logging.getLogger("geometry")


class GroundPlaneGeometry:
    def __init__(self, calib_dir: str, name: str, frame_wh: Tuple[int, int],
                 height_cm: float, alpha_deg: float, hfov_deg: float, vfov_deg: Optional[float] = None):
        w, h = frame_wh
        d = Path(calib_dir)
        intr, pose = d / f"{name}.npz", d / f"{name}_pose.npz"
        if intr.exists():
            z = np.load(intr)
            self.K, self.dist = z["K"].astype(np.float64), z["dist"].astype(np.float64)
            # 캘리브레이션 해상도와 지금 프레임 해상도가 다르면 K 스케일
            if "size" in z:
                cw, ch = [int(x) for x in z["size"]]
                if (cw, ch) != (w, h):
                    s = np.array([[w / cw, 0, 0], [0, h / ch, 0], [0, 0, 1]])
                    self.K = s @ self.K
            log.info("내부 파라미터 로드: %s", intr)
        else:
            fx = (w / 2) / math.tan(math.radians(hfov_deg) / 2)
            # 가로로 늘린 영상(USB → 카메라모듈3 비율)은 픽셀이 정사각이 아니므로 VFOV 로 fy 를 따로 잡는다
            fy = (h / 2) / math.tan(math.radians(vfov_deg) / 2) if vfov_deg else fx
            self.K = np.array([[fx, 0, w / 2], [0, fy, h / 2], [0, 0, 1]], dtype=np.float64)
            self.dist = np.zeros((1, 5))
            log.warning("캘리브레이션 파일 없음 (%s) → HFOV %.1f° / VFOV %s 근사 사용", intr, hfov_deg,
                        f"{vfov_deg:.1f}°" if vfov_deg else "정사각 픽셀")
        if pose.exists():
            p = np.load(pose)
            self.h, self.alpha = float(p["h"]), float(p["alpha"])
            log.info("장착 자세 로드: h=%.1fcm alpha=%.2f°", self.h, self.alpha)
        else:
            self.h, self.alpha = height_cm, alpha_deg
            log.warning("자세 파일 없음 (%s) → 설정값 h=%.1fcm alpha=%.1f° 사용", pose, self.h, self.alpha)

    def _normalized(self, u: float, v: float) -> Tuple[float, float]:
        pts = np.array([[[u, v]]], dtype=np.float64)
        x, y = cv2.undistortPoints(pts, self.K, self.dist)[0, 0]
        return float(x), float(y)

    def measure(self, xyxy) -> Optional[dict]:
        """박스 → {dist_cm, slant_cm, yaw_deg, phi_deg}. 수평선 위면 None."""
        x0, y0, x1, y1 = xyxy
        u, v = (x0 + x1) / 2, y1
        xn, yn = self._normalized(u, v)
        beta = math.degrees(math.atan(yn))
        phi = self.alpha + beta
        if phi <= 0.5:   # 수평선 근처는 1px 오차가 수십 cm 로 증폭되므로 버린다
            return None
        dist = self.h / math.tan(math.radians(phi))
        return dict(dist_cm=round(dist, 1), slant_cm=round(math.hypot(dist, self.h), 1),
                    yaw_deg=round(math.degrees(math.atan(xn)), 2), phi_deg=round(phi, 2))
