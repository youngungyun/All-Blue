"""
AI Hub 2-121 (연안어장 피해 유발 해양생물) 데이터셋에서
타깃 3종(아무르불가사리, 보라성게, 말똥성게)만 골라 YOLO 포맷으로 내보낸다.

- 입력: img/01-1.정식개방데이터 (화질개선전 Bbox 이미지 + Bbox 라벨 JSON)
- 분할: Source_video 단위 그룹 분할 (같은 영상의 프레임이 train/val/test에 섞이지 않게)
- 출력: <out>/images/{train,val,test}/*.jpg, <out>/labels/{train,val,test}/*.txt, <out>/data.yaml
- 이미지는 긴 변을 --long-side(기본 1280)로 축소 저장 (3840x2160 원본 그대로 학습하면 I/O 병목)

실행 예 (uv 사용):
  uv run --python 3.11 --with numpy,pillow,pandas,pyyaml python ml/dataset/build_yolo_dataset.py --out D:/datasets/urchin3 --limit 0
"""
import argparse, json, os, glob, random, sys
from collections import defaultdict
from multiprocessing import Pool
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "img", "01-1.정식개방데이터")
LABEL_DIRS = [os.path.join(ROOT, "Training", "02.라벨링데이터", "TL_TL_Bbox"),
              os.path.join(ROOT, "Validation", "02.라벨링데이터", "VL_VL_Bbox")]
IMG_DIRS = [os.path.join(ROOT, "Training", "01.원천데이터", "TS_TS_화질개선전_Bbox_1"),
            os.path.join(ROOT, "Training", "01.원천데이터", "TS_TS_화질개선전_Bbox_2"),
            os.path.join(ROOT, "Validation", "01.원천데이터", "VS_VS_화질개선전_Bbox")]

# 원본 category_id -> 새 클래스 id
TARGET = {1: 0, 5: 1, 6: 2}
NAMES = ["Asterias_amurensis", "Heliocidaris_crassispina", "Hemicentrotus"]  # 아무르불가사리, 보라성게, 말똥성게


def index_images():
    idx = {}
    for d in IMG_DIRS:
        if os.path.isdir(d):
            for f in os.listdir(d):
                idx[f] = os.path.join(d, f)
    return idx


def read_label(path):
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    im = d["images"]
    W, H = im["width"], im["height"]
    meta = im.get("metadata") or {}
    tgt, other = [], 0
    for a in d.get("annotations", []):
        cid = a.get("category_id")
        if cid in TARGET:
            x, y, w, h = a["bbox"]
            # 클리핑 + YOLO 정규화 (cx, cy, w, h)
            x0, y0 = max(0.0, x), max(0.0, y)
            x1, y1 = min(W, x + w), min(H, y + h)
            if x1 - x0 < 2 or y1 - y0 < 2:
                continue
            tgt.append((TARGET[cid], (x0 + x1) / 2 / W, (y0 + y1) / 2 / H, (x1 - x0) / W, (y1 - y0) / H))
        else:
            other += 1
    return dict(file_name=im["file_name"], video=meta.get("Source_video") or "NA", boxes=tgt, n_other=other)


def export_one(args):
    src, dst_img, dst_lbl, boxes, long_side, quality = args
    try:
        im = Image.open(src)
        im.draft("RGB", (long_side, long_side))  # JPEG 디코더 단계에서 1/2,1/4 축소 → 빠름
        im = im.convert("RGB")
        w, h = im.size
        s = long_side / max(w, h)
        if s < 1:
            im = im.resize((round(w * s), round(h * s)), Image.BILINEAR)
        im.save(dst_img, quality=quality, subsampling=0)
        with open(dst_lbl, "w") as f:
            for c, cx, cy, bw, bh in boxes:
                f.write(f"{c} {cx:.6f} {cy:.6f} {bw:.6f} {bh:.6f}\n")
        return True
    except Exception as e:
        return f"{src}: {e}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--long-side", type=int, default=1280)
    ap.add_argument("--quality", type=int, default=90)
    ap.add_argument("--split", default="0.8,0.1,0.1", help="train,val,test 비율 (영상 단위)")
    ap.add_argument("--bg-ratio", type=float, default=0.10, help="타깃이 없는 순수 배경 이미지를 타깃 이미지 수 대비 몇 % 넣을지")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--limit", type=int, default=0, help="디버그용: 타깃 이미지 N장만 (0이면 전체)")
    ap.add_argument("--workers", type=int, default=12)
    a = ap.parse_args()
    random.seed(a.seed)

    img_idx = index_images()
    print(f"디스크 이미지 {len(img_idx)}장 인덱싱", flush=True)

    label_paths = [p for d in LABEL_DIRS for p in glob.glob(os.path.join(d, "*.json"))]
    with Pool(a.workers) as pool:
        recs = pool.map(read_label, label_paths, chunksize=500)
    recs = [r for r in recs if r["file_name"] in img_idx]
    print(f"라벨 {len(label_paths)}개 중 이미지가 있는 것 {len(recs)}개", flush=True)

    target = [r for r in recs if r["boxes"]]
    background = [r for r in recs if not r["boxes"] and r["n_other"] > 0]  # 다른 종만 있는 이미지 → 하드 네거티브
    if a.limit:
        random.shuffle(target); target = target[: a.limit]
    n_bg = int(len(target) * a.bg_ratio)
    random.shuffle(background); background = background[:n_bg]
    print(f"타깃 이미지 {len(target)}장, 배경(하드 네거티브) 이미지 {len(background)}장", flush=True)

    # 영상 단위 그룹 분할 (클래스 균형은 영상 수가 많아 대체로 유지됨; 결과는 콘솔에서 확인)
    by_video = defaultdict(list)
    for r in target + background:
        by_video[r["video"]].append(r)
    videos = sorted(by_video); random.shuffle(videos)
    ratios = [float(x) for x in a.split.split(",")]
    n = len(videos); n_tr = int(n * ratios[0]); n_va = int(n * ratios[1])
    split_of = {}
    for i, v in enumerate(videos):
        split_of[v] = "train" if i < n_tr else ("val" if i < n_tr + n_va else "test")

    jobs, counts = [], defaultdict(lambda: defaultdict(int))
    for split in ["train", "val", "test"]:
        os.makedirs(os.path.join(a.out, "images", split), exist_ok=True)
        os.makedirs(os.path.join(a.out, "labels", split), exist_ok=True)
    for v, rs in by_video.items():
        sp = split_of[v]
        for r in rs:
            stem = os.path.splitext(r["file_name"])[0]
            jobs.append((img_idx[r["file_name"]],
                         os.path.join(a.out, "images", sp, stem + ".jpg"),
                         os.path.join(a.out, "labels", sp, stem + ".txt"),
                         r["boxes"], a.long_side, a.quality))
            counts[sp]["images"] += 1
            for b in r["boxes"]:
                counts[sp][NAMES[b[0]]] += 1

    print("분할 결과:")
    for sp in ["train", "val", "test"]:
        print(f"  {sp}: {dict(counts[sp])}")

    errs = 0
    with Pool(a.workers) as pool:
        for i, res in enumerate(pool.imap_unordered(export_one, jobs, chunksize=32)):
            if res is not True:
                errs += 1; print(res, file=sys.stderr)
            if i % 5000 == 0:
                print(f"  {i}/{len(jobs)}", flush=True)
    print(f"완료: {len(jobs) - errs}장 저장, 오류 {errs}건")

    with open(os.path.join(a.out, "data.yaml"), "w", encoding="utf-8") as f:
        f.write(f"path: {os.path.abspath(a.out)}\ntrain: images/train\nval: images/val\ntest: images/test\n")
        f.write(f"nc: {len(NAMES)}\nnames: {NAMES}\n")
    with open(os.path.join(a.out, "split_by_video.json"), "w", encoding="utf-8") as f:
        json.dump(split_of, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
