"""
라즈베리파이 3B+ + C270 에서 쓰는 추론 전처리.
카메라 입력: 1280x720 (또는 640x480), BGR, uint8  →  모델 입력: (1,3,S,S), RGB, float32 0~1, 레터박스.
학습 때 Ultralytics YOLO 기본 설정(레터박스 + /255, 정규화 평균/표준편차 없음)을 썼다면 이 함수와 정확히 일치한다.
"""
import cv2
import numpy as np


def letterbox(img_bgr: np.ndarray, size: int = 320, pad_value: int = 114):
    """긴 변을 size에 맞추고 나머지를 회색(114)으로 채운다. 역변환용 (scale, pad_x, pad_y) 반환."""
    h, w = img_bgr.shape[:2]
    s = size / max(h, w)
    nw, nh = round(w * s), round(h * s)
    resized = cv2.resize(img_bgr, (nw, nh), interpolation=cv2.INTER_LINEAR)
    canvas = np.full((size, size, 3), pad_value, dtype=np.uint8)
    px, py = (size - nw) // 2, (size - nh) // 2
    canvas[py:py + nh, px:px + nw] = resized
    return canvas, s, px, py


def to_model_input(img_bgr: np.ndarray, size: int = 320):
    """BGR uint8 HWC → RGB float32 CHW [0,1], 배치 차원 포함."""
    lb, s, px, py = letterbox(img_bgr, size)
    rgb = cv2.cvtColor(lb, cv2.COLOR_BGR2RGB)
    x = rgb.astype(np.float32) / 255.0          # 0~255 정수 → 0~1 실수
    x = np.ascontiguousarray(x.transpose(2, 0, 1))[None]  # HWC → CHW, 배치
    return x, (s, px, py)


def boxes_to_frame(xyxy: np.ndarray, meta, frame_shape):
    """모델 출력(레터박스 좌표)을 원본 프레임 좌표로 되돌린다."""
    s, px, py = meta
    out = xyxy.copy()
    out[:, [0, 2]] = (out[:, [0, 2]] - px) / s
    out[:, [1, 3]] = (out[:, [1, 3]] - py) / s
    h, w = frame_shape[:2]
    out[:, [0, 2]] = out[:, [0, 2]].clip(0, w)
    out[:, [1, 3]] = out[:, [1, 3]].clip(0, h)
    return out


def open_c270(index: int = 0, width: int = 1280, height: int = 720, fps: int = 30):
    """C270을 MJPEG 모드로 연다. YUYV로 열면 USB2.0 대역폭 때문에 720p에서 프레임이 떨어진다."""
    cap = cv2.VideoCapture(index, cv2.CAP_V4L2)
    cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*"MJPG"))
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
    cap.set(cv2.CAP_PROP_FPS, fps)
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)  # 최신 프레임만 (파이에서 추론이 느려 버퍼가 쌓이는 것 방지)
    return cap


if __name__ == "__main__":
    cap = open_c270()
    ok, frame = cap.read()
    assert ok, "카메라를 열 수 없음"
    x, meta = to_model_input(frame, 320)
    print("frame", frame.shape, frame.dtype, "→ model input", x.shape, x.dtype, x.min(), x.max())
