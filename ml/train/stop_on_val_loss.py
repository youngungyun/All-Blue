"""
val loss 조기 종료 감시기.

results.csv 를 주기적으로 읽어 val 총손실(box+cls+dfl)이 연속 N 에폭 상승하면 학습 프로세스를 종료하고,
best.pt 로 eval / export 단계를 이어서 실행한다. (Ultralytics 자체 patience 는 mAP 기준이라 별도로 둔다)

  ml\\.venv\\Scripts\\python.exe ml\\train\\stop_on_val_loss.py --name yolo11s_640 --patience 3
"""
import argparse, csv, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PY = sys.executable


def log(msg, f):
    line = f"[{time.strftime('%m-%d %H:%M:%S')}] {msg}"
    print(line, flush=True); f.write(line + "\n"); f.flush()


def read_val_loss(csv_path):
    with open(csv_path, newline="") as fh:
        rows = list(csv.DictReader(fh))
    out = []
    for r in rows:
        r = {k.strip(): v.strip() for k, v in r.items()}
        out.append((int(r["epoch"]), float(r["val/box_loss"]) + float(r["val/cls_loss"]) + float(r["val/dfl_loss"])))
    return out


def find_train_pids():
    cmd = ("Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*run_pipeline.py*' -and $_.Name -like 'python*' } "
           "| Select-Object -ExpandProperty ProcessId")
    res = subprocess.run(["powershell", "-NoProfile", "-Command", cmd], capture_output=True, text=True)
    return [int(x) for x in res.stdout.split() if x.strip().isdigit()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="yolo11s_640")
    ap.add_argument("--patience", type=int, default=3, help="val 총손실이 직전 에폭보다 연속 N번 오르면 중단")
    ap.add_argument("--interval", type=int, default=60)
    a = ap.parse_args()

    run_dir = ROOT / "runs" / "detect" / a.name
    csv_path = run_dir / "results.csv"
    with open(ROOT / "runs" / f"val_loss_watch_{a.name}.log", "a", encoding="utf-8") as f:
        log(f"감시 시작: {csv_path} (patience={a.patience})", f)
        seen = 0
        while True:
            pids = find_train_pids()
            if not pids:
                log("학습 프로세스 없음 → 학습이 자체 종료된 것으로 보고 감시 종료 (파이프라인이 eval/export 수행)", f)
                return
            if csv_path.exists():
                hist = read_val_loss(csv_path)
                if len(hist) > seen:
                    seen = len(hist)
                    ep, v = hist[-1]
                    best = min(hist, key=lambda x: x[1])
                    log(f"epoch {ep}: val_total={v:.4f} (최저 {best[1]:.4f} @ epoch {best[0]})", f)
                    inc = 0
                    for i in range(len(hist) - 1, 0, -1):
                        if hist[i][1] > hist[i - 1][1]:
                            inc += 1
                        else:
                            break
                    if inc >= a.patience:
                        log(f"val 총손실 {inc} 에폭 연속 상승 → 학습 중단 (pid={pids})", f)
                        for pid in pids:
                            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True)
                        time.sleep(10)
                        for stage in ("eval", "export"):
                            log(f"{stage} 단계 실행 (best.pt)", f)
                            r = subprocess.run([PY, str(ROOT / "ml" / "train" / "run_pipeline.py"), "--stage", stage, "--name", a.name],
                                               cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8", errors="ignore")
                            tail = "\n".join(r.stdout.strip().splitlines()[-6:])
                            log(f"{stage} 종료 코드 {r.returncode}\n{tail}", f)
                        log("완료", f)
                        return
            time.sleep(a.interval)


if __name__ == "__main__":
    main()
