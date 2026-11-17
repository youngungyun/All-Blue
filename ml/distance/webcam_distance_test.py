"""
단안 거리 추정(A: 바닥 기하, C: 접근 시 크기 변화) 테스트 스크립트.
기본 입력은 라즈베리파이 카메라 모듈 3 스트림이며(젯슨에서 실행), --src "" 를 주면 로컬 웹캠으로도 돈다.

영상 소스 (라즈베리파이에서 먼저 띄워 둔다)
  rpicam-vid -t 0 --width 640 --height 480 --framerate 30 --autofocus-mode continuous --inline --listen -o tcp://0.0.0.0:8554
  calib 때는 초점이 움직이면 f 가 변하므로 --autofocus-mode manual --lens-position 2.0 (약 50cm) 으로 고정해서 띄운다.

사용 순서 (젯슨)
  1) 내부 파라미터:  python webcam_distance_test.py calib --name cm3
     체커보드를 여러 각도/거리로 비추며 SPACE로 15~25장 저장 → ENTER로 계산
  2) 장착 자세:      python webcam_distance_test.py pose --name cm3
     카메라를 최종 위치에 고정, 체커보드를 바닥에 눕히고 SPACE 여러 번 → ENTER로 h, α 저장
  3) 거리 측정:      python webcam_distance_test.py run --name cm3 --model best.pt --imgsz 640 --conf 0.35
     --model 없으면 라이브 화면에서 마우스로 물체 박스를 드래그 → 트래커가 따라가며 박스 위에 거리 표시
  화면 좌상단 phi = 내려다보는 수직 각도, yaw = 좌우 방위각(오른쪽 +)

run 화면 키
  SPACE  C 방식 샘플 기록 (웹캠을 --step cm 만큼 물체 쪽으로 옮긴 뒤 누른다)
  r      C 방식 샘플 초기화
  b      (수동 모드) 박스 다시 지정
  q/ESC  종료
"""
import argparse
import math
from pathlib import Path

import cv2
import numpy as np

CALIB_DIR = Path(__file__).parent / "calib"


def open_cam(args):
    if args.src:
        # 라즈베리파이 rpicam-vid --listen 스트림 (H.264 over TCP). 해상도는 파이 쪽 인자로 정해진다.
        url = f"tcp://{args.src}:{args.port}"
        cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
        if not cap.isOpened():
            raise SystemExit(f"스트림 {url} 에 연결할 수 없습니다. 파이에서 rpicam-vid --listen 이 떠 있는지 확인")
        return cap
    # 로컬 웹캠 (PC 테스트용). --src "" 로 호출하면 이 경로를 탄다.
    cap = cv2.VideoCapture(args.cam, cv2.CAP_DSHOW) if hasattr(cv2, "CAP_DSHOW") else cv2.VideoCapture(args.cam)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, args.width)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, args.height)
    if not cap.isOpened():
        raise SystemExit(f"카메라 {args.cam}번을 열 수 없습니다.")
    return cap


def board_points(args):
    """체커보드 내부 코너의 실제 좌표(cm, z=0 평면)."""
    pts = np.zeros((args.rows * args.cols, 3), np.float32)
    pts[:, :2] = np.mgrid[0:args.cols, 0:args.rows].T.reshape(-1, 2) * args.square
    return pts


def find_corners(gray, args):
    ok, corners = cv2.findChessboardCorners(gray, (args.cols, args.rows),
                                            cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if ok:
        corners = cv2.cornerSubPix(gray, corners, (11, 11), (-1, -1),
                                   (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 1e-3))
    return ok, corners


def load_intrinsics(args, shape):
    f = CALIB_DIR / f"{args.name}_intrinsics.npz"
    if f.exists():
        d = np.load(f)
        if tuple(d["size"]) != (shape[1], shape[0]):
            print(f"[경고] 캘리브레이션 해상도 {tuple(d['size'])} ≠ 현재 {(shape[1], shape[0])}")
        return d["K"], d["dist"]
    # 캘리브레이션 전 임시값: 수평 화각으로 f 추정, 왜곡 없음
    h, w = shape[:2]
    fx = (w / 2) / math.tan(math.radians(args.hfov) / 2)
    print(f"[임시] 내부 파라미터 없음 → hfov={args.hfov}° 로 fx=fy≈{fx:.0f}px 가정")
    return np.array([[fx, 0, w / 2], [0, fx, h / 2], [0, 0, 1]], np.float64), np.zeros(5)


# ---------------------------------------------------------------- 1) calib
def cmd_calib(args):
    cap = open_cam(args)
    obj, img, size = [], [], None
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        size = gray.shape[::-1]
        found, corners = find_corners(gray, args)
        vis = frame.copy()
        if found:
            cv2.drawChessboardCorners(vis, (args.cols, args.rows), corners, found)
        cv2.putText(vis, f"saved {len(img)}  SPACE=save ENTER=calibrate q=quit", (10, 25),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
        cv2.imshow("calib", vis)
        k = cv2.waitKey(1) & 0xFF
        if k == 32 and found:
            obj.append(board_points(args))
            img.append(corners)
        elif k == 13 and len(img) >= 8:
            break
        elif k in (ord("q"), 27):
            return
    cap.release()
    cv2.destroyAllWindows()
    rms, K, dist, _, _ = cv2.calibrateCamera(obj, img, size, None, None)
    CALIB_DIR.mkdir(exist_ok=True)
    np.savez(CALIB_DIR / f"{args.name}_intrinsics.npz", K=K, dist=dist, size=np.array(size))
    print(f"재투영 오차 {rms:.3f}px (0.5 이하 양호)")
    print(f"fx={K[0,0]:.1f} fy={K[1,1]:.1f} cx={K[0,2]:.1f} cy={K[1,2]:.1f}")
    print("dist =", dist.ravel())


# ---------------------------------------------------------------- 2) pose
def solve_pose(corners, args, K, dist):
    ok, rvec, tvec = cv2.solvePnP(board_points(args), corners, K, dist)
    R, _ = cv2.Rodrigues(rvec)
    n = R[:, 2]                                        # 바닥 법선 (카메라 기준)
    h = abs(n @ tvec.ravel())                          # 카메라 ↔ 바닥 수직 거리
    alpha = math.degrees(math.asin(abs(R[2, 2])))      # 광축이 바닥과 이루는 각
    roll = math.degrees(math.asin(R[0, 2]))            # 좌우 기울어짐
    return h, alpha, roll


def cmd_pose(args):
    cap = open_cam(args)
    ok, frame = cap.read()
    K, dist = load_intrinsics(args, frame.shape)
    samples = []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        found, corners = find_corners(gray, args)
        vis = frame.copy()
        if found:
            cv2.drawChessboardCorners(vis, (args.cols, args.rows), corners, found)
            h, a, r = solve_pose(corners, args, K, dist)
            cv2.putText(vis, f"h={h:.1f}cm  alpha={a:.2f}deg  roll={r:.2f}deg", (10, 55),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        cv2.putText(vis, f"samples {len(samples)}  SPACE=add ENTER=save q=quit", (10, 25),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
        cv2.imshow("pose", vis)
        k = cv2.waitKey(1) & 0xFF
        if k == 32 and found:
            samples.append(solve_pose(corners, args, K, dist))
        elif k == 13 and samples:
            break
        elif k in (ord("q"), 27):
            return
    cap.release()
    cv2.destroyAllWindows()
    h, a, r = np.mean(samples, axis=0)
    CALIB_DIR.mkdir(exist_ok=True)
    np.savez(CALIB_DIR / f"{args.name}_pose.npz", h=h, alpha=a, roll=r)
    print(f"평균 h={h:.2f}cm  alpha={a:.3f}°  roll={r:.3f}°  (샘플 {len(samples)}개, 표준편차 α={np.std(samples, axis=0)[1]:.3f}°)")


# ---------------------------------------------------------------- 3) run
def look_down_angle(u, v, K, dist, alpha_deg):
    """박스 아랫변 점 (u,v)를 내려다보는 각도 φ = α + β (도)."""
    pt = cv2.undistortPoints(np.array([[[u, v]]], np.float64), K, dist)  # 정규화 좌표
    beta = math.atan(pt[0, 0, 1])
    return alpha_deg + math.degrees(beta)


def ground_distance(u, v, K, dist, h, alpha_deg):
    """A 방식: 박스 아랫변 점 (u,v) → 바닥 거리 Z = h / tan(φ). 수평선 위면 None."""
    phi = math.radians(look_down_angle(u, v, K, dist, alpha_deg))
    return h / math.tan(phi) if phi > 1e-3 else None


class ApproachEstimator:
    """C 방식: 전진 거리 s에 대한 1/h 직선을 맞춰 1/h=0 이 되는 s를 물체 위치로 본다."""

    def __init__(self):
        self.s, self.inv_h = [], []

    def add(self, s, box_h):
        self.s.append(s)
        self.inv_h.append(1.0 / box_h)

    def remaining(self):
        if len(self.s) < 2:
            return None
        a, b = np.polyfit(self.s, self.inv_h, 1)
        if a >= 0:          # 가까워지는데 박스가 안 커짐 → 의미 없음
            return None
        return -b / a - self.s[-1]


def make_tracker():
    for name in ("TrackerCSRT_create", "TrackerKCF_create", "TrackerMIL_create"):
        if hasattr(cv2, name):
            return getattr(cv2, name)()
        if hasattr(cv2, "legacy") and hasattr(cv2.legacy, name):
            return getattr(cv2.legacy, name)()
    raise SystemExit("OpenCV 트래커를 찾을 수 없습니다. opencv-contrib-python 설치 또는 --model 사용")


class BoxDrawer:
    """라이브 화면 위에서 마우스 드래그로 박스를 지정한다 (화면이 멈추지 않음)."""

    def __init__(self):
        self.start = self.cur = self.done = None

    def __call__(self, event, x, y, flags, _):
        if event == cv2.EVENT_LBUTTONDOWN:
            self.start, self.cur, self.done = (x, y), (x, y), None
        elif event == cv2.EVENT_MOUSEMOVE and self.start:
            self.cur = (x, y)
        elif event == cv2.EVENT_LBUTTONUP and self.start:
            (x0, y0), self.start = self.start, None
            if abs(x - x0) > 5 and abs(y - y0) > 5:
                self.done = (min(x0, x), min(y0, y), abs(x - x0), abs(y - y0))

    def take(self):
        roi, self.done = self.done, None
        return roi


def put_label(img, text, org, scale=1.0, color=(0, 255, 0)):
    """배경 상자를 깔고 큰 글씨로 표시."""
    (tw, th), base = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, scale, 2)
    x, y = int(org[0]), int(org[1])
    x = max(0, min(x, img.shape[1] - tw - 8))
    y = max(th + 8, min(y, img.shape[0] - base - 4))
    cv2.rectangle(img, (x, y - th - 8), (x + tw + 8, y + base + 2), (0, 0, 0), -1)
    cv2.putText(img, text, (x + 4, y - 2), cv2.FONT_HERSHEY_SIMPLEX, scale, color, 2)


def cmd_run(args):
    cap = open_cam(args)
    ok, frame = cap.read()
    K, dist = load_intrinsics(args, frame.shape)
    # 우선순위: 명령줄 --h/--alpha > pose 파일 > 기본값(30cm, 20°)
    h_cam, alpha = 30.0, 20.0
    pose_f = CALIB_DIR / f"{args.name}_pose.npz"
    if pose_f.exists():
        p = np.load(pose_f)
        h_cam, alpha = float(p["h"]), float(p["alpha"])
    elif args.h is None or args.alpha is None:
        print(f"[임시] 자세 파일 없음 → 빠진 값은 기본값 사용")
    if args.h is not None:
        h_cam = args.h
    if args.alpha is not None:
        alpha = args.alpha
    print(f"[{args.name}] h={h_cam:.1f}cm, α={alpha:.2f}°")

    model = None
    if args.model:
        from ultralytics import YOLO
        model = YOLO(args.model)

    cv2.namedWindow("run")
    drawer = BoxDrawer()
    cv2.setMouseCallback("run", drawer)
    tracker, est, z_smooth = None, ApproachEstimator(), None
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        H, W = frame.shape[:2]

        box, all_dets, top_label = None, [], ""  # x1, y1, x2, y2
        if model is not None:
            r = model.predict(frame, imgsz=args.imgsz, conf=args.conf, verbose=False)[0]
            all_dets = [(r.names[int(c)], float(s), b.cpu().numpy())
                        for b, s, c in zip(r.boxes.xyxy, r.boxes.conf, r.boxes.cls)]
            if len(r.boxes):
                i = int(r.boxes.conf.argmax())
                box = r.boxes.xyxy[i].cpu().numpy()
                top_label = f"{r.names[int(r.boxes.cls[i])]} {float(r.boxes.conf[i]):.2f}"
        else:
            roi = drawer.take()
            if roi is not None:
                tracker = make_tracker()
                tracker.init(frame, roi)
            if tracker is not None:
                ok_t, (x, y, w, h) = tracker.update(frame)
                if ok_t:
                    box = np.array([x, y, x + w, y + h])

        vis = frame.copy()
        # 모든 탐지 결과를 클래스명과 함께 표시 (거리 계산은 아래에서 최고 신뢰도 박스 하나만)
        if model is not None:
            for name, conf_, (ax1, ay1, ax2, ay2) in all_dets:
                col = (0, 0, 255) if name.startswith("Asterias") else (255, 0, 160) if name.startswith("Helio") else (0, 200, 0)
                cv2.rectangle(vis, (int(ax1), int(ay1)), (int(ax2), int(ay2)), col, 1)
                cv2.putText(vis, f"{name} {conf_:.2f}", (int(ax1), int(ay2) + 14), cv2.FONT_HERSHEY_SIMPLEX, 0.45, col, 1)
            info_det = f"detections: {len(all_dets)}" + (f"  top: {top_label}" if box is not None else "")
        # 수평선: φ=0 이 되는 행. 박스 아랫변이 이 선보다 위면 A 방식으로 거리 계산 불가
        horizon = K[1, 2] - K[1, 1] * math.tan(math.radians(alpha))
        if 0 <= horizon < H:
            cv2.line(vis, (0, int(horizon)), (W, int(horizon)), (128, 128, 128), 1)
            cv2.putText(vis, "horizon", (W - 80, int(horizon) - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (160, 160, 160), 1)
        info = [f"[{args.name}] h={h_cam:.1f}cm alpha={alpha:.2f}deg  C samples={len(est.s)}"]
        if model is not None:
            info.append(info_det)
        if model is None and tracker is None:
            info.append("Drag a box around the object with the mouse")
        if drawer.start:  # 드래그 중인 박스 미리보기
            cv2.rectangle(vis, drawer.start, drawer.cur, (255, 255, 255), 1)
        clipped = False
        if box is None:
            z_smooth = None
        else:
            x1, y1, x2, y2 = box
            clipped = x1 <= 2 or y1 <= 2 or x2 >= W - 2 or y2 >= H - 2
            cv2.rectangle(vis, (int(x1), int(y1)), (int(x2), int(y2)), (0, 0, 255) if clipped else (255, 128, 0), 2)
            u, v = (x1 + x2) / 2, y2
            cv2.circle(vis, (int(u), int(v)), 5, (0, 255, 0), -1)
            z = ground_distance(u, v, K, dist, h_cam, alpha)
            if z is None:
                z_smooth = None
                put_label(vis, "A: above horizon", (x1, y1 - 6), 0.8, (0, 0, 255))
            else:
                # 숫자가 덜 떨리도록 지수 이동 평균
                z_smooth = z if z_smooth is None else 0.7 * z_smooth + 0.3 * z
                # 아랫변이 1px 틀리면 거리가 얼마나 변하나 → 수평선에 가까울수록 커짐
                z_up = ground_distance(u, v - 1, K, dist, h_cam, alpha)
                err = abs(z_up - z) if z_up else float("inf")
                color = (0, 255, 0) if err < 2 else (0, 200, 255) if err < 10 else (0, 0, 255)
                slant = math.hypot(z_smooth, h_cam)   # 렌즈에서 접지점까지 직선(대각선) 거리
                put_label(vis, f"A: {z_smooth:.1f} cm  slant {slant:.1f} cm  (+-{err:.1f}/px)",
                          (x1, y1 - 6), 0.8, color)
            phi = look_down_angle(u, v, K, dist, alpha)
            yaw = math.degrees(math.atan((u - K[0, 2]) / K[0, 0]))   # 좌우 방위각. 오른쪽 +, 정면 0
            info.append(f"phi = {phi:.2f}deg (alpha {alpha:.2f} + beta {phi - alpha:.2f})   yaw = {yaw:+.2f}deg")
            info.append(f"box h = {y2 - y1:.0f}px" + ("  [CLIPPED]" if clipped else ""))
        rem = est.remaining()
        if rem is not None:
            put_label(vis, f"C: {rem:.1f} cm", (10, H - 12), 1.0, (255, 200, 0))
        for i, t in enumerate(info):
            cv2.putText(vis, t, (10, 25 + 28 * i), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
        cv2.imshow("run", vis)

        k = cv2.waitKey(1) & 0xFF
        if k in (ord("q"), 27):
            break
        if k == 32 and box is not None and not clipped:
            est.add(len(est.s) * args.step, box[3] - box[1])
        elif k == ord("r"):
            est = ApproachEstimator()
        elif k == ord("b") and model is None:
            tracker = None  # 박스 해제, 다시 드래그
    cap.release()
    cv2.destroyAllWindows()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("mode", choices=["calib", "pose", "run"])
    ap.add_argument("--name", default="webcam", help="캘리브레이션 파일 이름 (카메라별로 다르게)")
    ap.add_argument("--src", default="100.120.181.44",
                    help="라즈베리파이 IP (rpicam-vid --listen 스트림). 빈 문자열 \"\" 이면 --cam 로컬 웹캠 사용")
    ap.add_argument("--port", type=int, default=8554)
    ap.add_argument("--cam", type=int, default=0, help="--src 가 비었을 때 쓸 로컬 웹캠 번호")
    ap.add_argument("--width", type=int, default=640)
    ap.add_argument("--height", type=int, default=480)
    ap.add_argument("--cols", type=int, default=9, help="체커보드 가로 내부 코너 수")
    ap.add_argument("--rows", type=int, default=6, help="체커보드 세로 내부 코너 수")
    ap.add_argument("--square", type=float, default=2.5, help="체커보드 칸 크기 (cm)")
    ap.add_argument("--hfov", type=float, default=60.0, help="내부 파라미터 없을 때 쓸 수평 화각")
    ap.add_argument("--h", type=float, help="카메라 높이 (cm). 주면 pose 파일보다 우선")
    ap.add_argument("--alpha", type=float, help="숙인 각도 (도). 정면 카메라는 0. 주면 pose 파일보다 우선")
    ap.add_argument("--step", type=float, default=5.0, help="C 방식: SPACE 한 번당 전진 거리 (cm)")
    ap.add_argument("--model", help="YOLO 가중치 (.pt/.onnx). 없으면 수동 박스+트래커")
    ap.add_argument("--imgsz", type=int, default=320)
    ap.add_argument("--conf", type=float, default=0.4)
    args = ap.parse_args()
    {"calib": cmd_calib, "pose": cmd_pose, "run": cmd_run}[args.mode](args)


if __name__ == "__main__":
    main()
