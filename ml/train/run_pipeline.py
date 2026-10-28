"""
YOLO11 학습 → test 분할 평가 → ONNX export 를 한 번에 돌리는 파이프라인.

실행 (프로젝트 루트에서, ml/.venv 사용):
  ml\\.venv\\Scripts\\python.exe ml\\train\\run_pipeline.py --stage all
  ml\\.venv\\Scripts\\python.exe ml\\train\\run_pipeline.py --stage eval --weights runs/detect/yolo11s_640/weights/best.pt

단계:
  train  : yolo11s.pt 에서 fine-tune (AMP, mosaic 등 Ultralytics 기본 증강)
  eval   : best.pt 로 val / test 분할 mAP 계산
  export : best.pt → ONNX (opset 12, dynamic=False, simplify)
           TensorRT .engine 은 Jetson 위에서 빌드해야 하므로 여기서는 만들지 않는다 (jetson/README.md 참고)
"""
import argparse, json, os, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "ml" / "dataset" / "yolo_output" / "data.yaml"
RUNS = ROOT / "runs" / "detect"


def stage_train(a):
    from ultralytics import YOLO
    model = YOLO(a.model)
    model.train(
        data=str(DATA), imgsz=a.imgsz, epochs=a.epochs, batch=a.batch, workers=a.workers,
        project=str(RUNS), name=a.name, exist_ok=True,
        device=0, amp=True, cache=False, fraction=a.fraction,
        patience=15,             # 15 에폭 동안 val mAP 개선 없으면 조기 종료
        close_mosaic=10,         # 마지막 10 에폭은 mosaic 끄고 실제 분포로 수렴
        optimizer="auto", cos_lr=True,
        plots=True, verbose=True, seed=42,
    )
    return RUNS / a.name / "weights" / "best.pt"


def stage_eval(a, weights):
    from ultralytics import YOLO
    model = YOLO(str(weights))
    out = {}
    for split in ["val", "test"]:
        m = model.val(data=str(DATA), split=split, imgsz=a.imgsz, batch=16, device=0, half=True,
                      project=str(RUNS), name=f"{a.name}_eval_{split}", exist_ok=True, plots=True, verbose=False)
        names = model.names
        out[split] = {
            "mAP50": round(float(m.box.map50), 4), "mAP50-95": round(float(m.box.map), 4),
            "per_class_mAP50-95": {names[i]: round(float(v), 4) for i, v in zip(m.box.ap_class_index, m.box.maps[m.box.ap_class_index])},
            "precision": round(float(m.box.mp), 4), "recall": round(float(m.box.mr), 4),
        }
        print(f"[{split}] {json.dumps(out[split], ensure_ascii=False)}", flush=True)
    with open(RUNS / a.name / "eval_summary.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    return out


def stage_export(a, weights):
    from ultralytics import YOLO
    model = YOLO(str(weights))
    path = model.export(format="onnx", imgsz=a.imgsz, opset=12, simplify=True, dynamic=False, half=False, device=0)
    print(f"ONNX 저장: {path}", flush=True)
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", default="all", choices=["all", "train", "eval", "export"])
    ap.add_argument("--model", default="yolo11s.pt")
    ap.add_argument("--name", default="yolo11s_640")
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--epochs", type=int, default=50)
    ap.add_argument("--batch", type=int, default=16, help="8GB GPU 기준 yolo11s@640 은 16이 안전 (32는 OOM 위험)")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--fraction", type=float, default=1.0, help="train 데이터 사용 비율 (스모크 테스트용, 예: 0.02)")
    ap.add_argument("--weights", default=None, help="eval/export 단계에서 쓸 가중치 (기본: runs/detect/<name>/weights/best.pt)")
    a = ap.parse_args()

    t0 = time.time()
    weights = Path(a.weights) if a.weights else RUNS / a.name / "weights" / "best.pt"
    if a.stage in ("all", "train"):
        weights = stage_train(a)
        print(f"학습 완료 ({(time.time() - t0) / 3600:.2f} h) → {weights}", flush=True)
    if a.stage in ("all", "eval"):
        stage_eval(a, weights)
    if a.stage in ("all", "export"):
        stage_export(a, weights)
    print(f"총 소요 {(time.time() - t0) / 3600:.2f} h", flush=True)


if __name__ == "__main__":
    main()
