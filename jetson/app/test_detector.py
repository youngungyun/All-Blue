"""
Detector 단독 테스트: test 분할 이미지 몇 장(또는 지정 이미지/영상)에 추론해 결과와 속도를 출력하고 시각화 저장.

  python jetson/app/test_detector.py --weights runs/detect/yolo11s_640/weights/best.pt --n 8
  python jetson/app/test_detector.py --weights best.engine --source /dev/video0   # Jetson 카메라
"""
import argparse, glob, os, random, sys, time
from pathlib import Path
import cv2

sys.path.insert(0, str(Path(__file__).resolve().parent))
from detector import Detector, parse_class_conf

ROOT = Path(__file__).resolve().parents[2]
COLORS = {0: (60, 60, 255), 1: (255, 60, 160), 2: (60, 200, 60)}


def draw(frame, dets):
    for d in dets:
        x0, y0, x1, y1 = map(int, d.xyxy)
        cv2.rectangle(frame, (x0, y0), (x1, y1), COLORS[d.cls], 2)
        cv2.putText(frame, f"{d.name} {d.conf:.2f}", (x0, max(0, y0 - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, COLORS[d.cls], 1)
    return frame


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights", required=True)
    ap.add_argument("--source", default=None, help="이미지/영상 경로 또는 카메라 인덱스. 없으면 test 분할에서 랜덤 n장")
    ap.add_argument("--n", type=int, default=8)
    ap.add_argument("--conf", type=float, default=0.35)
    ap.add_argument("--class-conf", default="0:0.6", help='클래스별 임계값 "0:0.6,2:0.4". 빈 문자열이면 --conf 하나만')
    ap.add_argument("--out", default=str(ROOT / "runs" / "detector_test"))
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)

    det = Detector(a.weights, conf=a.conf, class_conf=parse_class_conf(a.class_conf))
    if a.source is None:
        imgs = glob.glob(str(ROOT / "ml" / "dataset" / "yolo_output" / "images" / "test" / "*.jpg"))
        random.seed(0); random.shuffle(imgs); imgs = imgs[: a.n]
        times = []
        for p in imgs:
            frame = cv2.imread(p)
            t = time.perf_counter(); dets = det.detect(frame); times.append(time.perf_counter() - t)
            print(f"{os.path.basename(p)}: {[(d.name, round(d.conf, 2)) for d in dets]}")
            cv2.imwrite(os.path.join(a.out, os.path.basename(p)), draw(frame, dets))
        print(f"평균 추론 {sum(times) / len(times) * 1000:.1f} ms/frame (전처리+NMS 포함) → 저장: {a.out}")
    else:
        src = int(a.source) if a.source.isdigit() else a.source
        cap = cv2.VideoCapture(src)
        n, t0 = 0, time.perf_counter()
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            dets = det.detect(frame); n += 1
            if n % 30 == 0:
                print(f"{n / (time.perf_counter() - t0):.1f} FPS  최근: {[(d.name, round(d.conf, 2)) for d in dets]}")
            if n == 1 or n % 100 == 0:
                cv2.imwrite(os.path.join(a.out, f"frame_{n:05d}.jpg"), draw(frame.copy(), dets))


if __name__ == "__main__":
    main()
