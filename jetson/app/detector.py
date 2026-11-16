"""
불가사리/성게 탐지 모듈 (Jetson 런타임용).

- 모델 로딩은 생성 시 한 번만. 이후 detect(frame) 을 프레임마다 호출.
- 가중치 포맷은 확장자로 자동 판별: .engine (TensorRT, Jetson 권장) / .onnx / .pt
- 전처리(레터박스 640, /255, RGB)와 후처리(NMS, 원본 좌표 복원)는 Ultralytics 가 학습 때와 동일하게 처리하므로
  ml/dataset/preprocess_infer.py 를 따로 쓰지 않는다. (수동 전처리로 바꿀 경우 imgsz 를 반드시 학습값 640 에 맞출 것)

사용 예:
    det = Detector("weights/best.engine", conf=0.35, class_conf={0: 0.6})   # 불가사리만 0.6, 나머지 0.35
    for d in det.detect(frame_bgr):
        print(d.name, d.conf, d.xyxy, d.center)
"""
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Tuple
import numpy as np

CLASS_NAMES = ["Asterias_amurensis", "Heliocidaris_crassispina", "Hemicentrotus"]  # 아무르불가사리, 보라성게, 말똥성게
STARFISH_CLASS = 0


def parse_class_conf(s: str) -> Dict[int, float]:
    """"0:0.6,2:0.4" → {0: 0.6, 2: 0.4}. 빈 문자열이면 {}"""
    out = {}
    for item in filter(None, (t.strip() for t in (s or "").split(","))):
        k, v = item.split(":")
        out[int(k)] = float(v)
    return out


@dataclass
class Detection:
    cls: int
    name: str
    conf: float
    xyxy: Tuple[float, float, float, float]   # 원본 프레임 픽셀 좌표 (x0, y0, x1, y1)

    @property
    def center(self) -> Tuple[float, float]:
        x0, y0, x1, y1 = self.xyxy
        return (x0 + x1) / 2, (y0 + y1) / 2

    @property
    def size(self) -> Tuple[float, float]:
        x0, y0, x1, y1 = self.xyxy
        return x1 - x0, y1 - y0

    @property
    def is_starfish(self) -> bool:
        return self.cls == STARFISH_CLASS


class Detector:
    def __init__(self, weights: str, imgsz: int = 640, conf: float = 0.35, iou: float = 0.5,
                 device: str = None, half: bool = True, classes: List[int] = None,
                 class_conf: Dict[int, float] = None):
        """
        weights : best.engine / best.onnx / best.pt 경로
        imgsz   : 학습 때 쓴 imgsz 와 동일해야 함 (.engine 은 빌드 시 고정되므로 바꿀 수 없음)
        conf    : 신뢰도 임계값. 미탐이 많으면 낮추고 오탐이 많으면 올린다
        class_conf : 클래스별 임계값 {cls: conf}. 여기 없는 클래스는 conf 를 쓴다
                     (실환경에서 낯선 물체가 불가사리로 잡히는 오탐이 많아 불가사리만 0.6 으로 올려 씀)
        classes : 특정 클래스만 받을 때 (예: [0] 이면 불가사리만)
        device  : "0" (GPU) / "cpu". 생략하면 환경변수 DEVICE, 그것도 없으면 "0"
        """
        device = device or os.environ.get("DEVICE", "0")
        from ultralytics import YOLO
        p = Path(weights)
        # CPU 에서는 FP16 불가. .engine/.onnx 는 정밀도가 빌드 때 고정되므로 .pt 일 때만 의미가 있다
        half = half and device != "cpu" and p.suffix == ".pt"
        if not p.exists():
            raise FileNotFoundError(f"가중치 없음: {p}")
        self.model = YOLO(str(p), task="detect")
        self.imgsz, self.conf, self.iou, self.device, self.half, self.classes = imgsz, conf, iou, device, half, classes
        self.class_conf = class_conf or {}
        # 모델에는 가장 낮은 임계값을 주고, 클래스별 임계값은 detect() 에서 다시 거른다 (NMS 는 클래스별이라 영향 없음)
        self.min_conf = min([conf, *self.class_conf.values()])
        self.names = self.model.names if isinstance(self.model.names, dict) else dict(enumerate(CLASS_NAMES))
        # 첫 추론은 CUDA 컨텍스트/엔진 초기화 때문에 느리므로 더미 프레임으로 워밍업
        self.detect(np.zeros((720, 1280, 3), dtype=np.uint8))

    def detect(self, frame_bgr: np.ndarray) -> List[Detection]:
        # half 는 넘기기만 해도 ultralytics 8.4 가 매 프레임 deprecated 경고를 찍으므로 .pt + GPU 일 때만 전달
        extra = {"half": True} if self.half else {}
        r = self.model.predict(frame_bgr, imgsz=self.imgsz, conf=self.min_conf, iou=self.iou, device=self.device,
                               classes=self.classes, verbose=False, **extra)[0]
        if r.boxes is None or len(r.boxes) == 0:
            return []
        xyxy = r.boxes.xyxy.cpu().numpy()
        confs = r.boxes.conf.cpu().numpy()
        clss = r.boxes.cls.cpu().numpy().astype(int)
        return [Detection(int(c), self.names.get(int(c), str(c)), float(s), tuple(map(float, b)))
                for b, s, c in zip(xyxy, confs, clss) if s >= self.class_conf.get(int(c), self.conf)]

    def detect_starfish(self, frame_bgr: np.ndarray) -> List[Detection]:
        return [d for d in self.detect(frame_bgr) if d.is_starfish]
