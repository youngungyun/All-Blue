"""
그리퍼 영역(ROI) 지정 → jetson/calib/grip_roi.json (프레임 대비 0~1 비율이라 해상도가 바뀌어도 그대로 쓴다).

화면이 있는 PC 에서 하단 카메라 프레임 한 장을 열고 그리퍼가 성게/불가사리를 담는 영역을 드래그 → Enter.
    python jetson/tools/set_grip_roi.py --image frame.jpg
    python jetson/tools/set_grip_roi.py --source udp://@:5000      # 스트림에서 바로 한 장

Jetson 에 모니터가 없으면 Jetson 에서 한 장 떠서 PC 로 옮긴다:
    ffmpeg -i "udp://@:5000" -frames:v 1 frame.jpg     (robot 컨테이너가 5000 을 쓰는 중이면 잠시 멈추거나 5001 사용)
결과 json 을 Jetson 의 jetson/calib/ 에 두고 robot 컨테이너를 재시작. 박스 영상(overlay)에 회색 사각형으로 보인다.
"""
import argparse
import json
from pathlib import Path

import cv2


def grab(source: str):
    src = int(source) if source.isdigit() else source
    cap = cv2.VideoCapture(src)
    for _ in range(30):   # 스트림 첫 프레임은 키프레임 전이라 깨져 있을 수 있어 몇 장 버린다
        ok, f = cap.read()
    cap.release()
    if not ok:
        raise SystemExit(f"프레임을 못 읽음: {source}")
    return f


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--image")
    g.add_argument("--source")
    ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "calib" / "grip_roi.json"))
    a = ap.parse_args()

    frame = cv2.imread(a.image) if a.image else grab(a.source)
    if frame is None:
        raise SystemExit(f"이미지를 못 읽음: {a.image}")
    h, w = frame.shape[:2]
    x, y, rw, rh = cv2.selectROI("grip ROI (drag, Enter=OK, c=cancel)", frame, showCrosshair=True)
    cv2.destroyAllWindows()
    if rw == 0 or rh == 0:
        raise SystemExit("취소됨")

    roi = [round(x / w, 4), round(y / h, 4), round((x + rw) / w, 4), round((y + rh) / h, 4)]
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"roi": roi, "frame_size": [w, h]}, indent=2), encoding="utf-8")
    print(f"저장: {out}  roi={roi}  (픽셀 {x},{y} {rw}x{rh} / 프레임 {w}x{h})")
    print(f"또는 .env 에 직접: GRIP_ROI={','.join(map(str, roi))}")


if __name__ == "__main__":
    main()
