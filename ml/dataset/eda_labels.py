"""
라벨 JSON 전체를 파싱해 EDA 통계를 출력한다. (결과 요약은 docs/dataset-eda-and-preprocessing.md 참고)
실행: uv run --python 3.11 --with numpy,pandas,pyarrow python ml/dataset/eda_labels.py
"""
import glob, json, os, sys
from multiprocessing import Pool
import pandas as pd

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "img", "01-1.정식개방데이터")
LABEL_DIRS = {("train", "bbox"): os.path.join(ROOT, "Training", "02.라벨링데이터", "TL_TL_Bbox"),
              ("train", "polygon"): os.path.join(ROOT, "Training", "02.라벨링데이터", "TL_TL_Polygon"),
              ("val", "bbox"): os.path.join(ROOT, "Validation", "02.라벨링데이터", "VL_VL_Bbox"),
              ("val", "polygon"): os.path.join(ROOT, "Validation", "02.라벨링데이터", "VL_VL_Polygon")}
IMG_DIRS = [os.path.join(ROOT, "Training", "01.원천데이터", "TS_TS_화질개선전_Bbox_1"),
            os.path.join(ROOT, "Training", "01.원천데이터", "TS_TS_화질개선전_Bbox_2"),
            os.path.join(ROOT, "Validation", "01.원천데이터", "VS_VS_화질개선전_Bbox"),
            os.path.join(ROOT, "Validation", "01.원천데이터", "VS_VS_화질개선전_Polygon")]
CAT = {1: "Asterias_amurensis(아무르불가사리)", 2: "Asterina_pectinifera(별불가사리)", 3: "Conch(소라류)", 4: "Ecklonia_cava(감태)",
       5: "Heliocidaris_crassispina(보라성게)", 6: "Hemicentrotus(말똥성게)", 7: "Sargassum(모자반)", 8: "Sea_hare(군소)", 9: "Turbo_cornutus(뿔소라)"}
TARGET = [1, 5, 6]


def parse(args):
    split, kind, path = args
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    im = d["images"]; md = im.get("metadata") or {}
    img = dict(split=split, kind=kind, file_name=im["file_name"], width=im["width"], height=im["height"],
               **{k: md.get(k) for k in ["Location", "Depth", "Transparency", "Distance", "Source_video", "Frame_no", "Collection_method"]})
    anns = [dict(split=split, kind=kind, file_name=im["file_name"], category_id=a["category_id"],
                 x=a["bbox"][0], y=a["bbox"][1], w=a["bbox"][2], h=a["bbox"][3]) for a in d.get("annotations", [])]
    return img, anns


if __name__ == "__main__":
    pd.set_option("display.width", 200); pd.set_option("display.max_columns", 30)
    tasks = [(s, k, p) for (s, k), d in LABEL_DIRS.items() for p in glob.glob(os.path.join(d, "*.json"))]
    with Pool(12) as pool:
        res = pool.map(parse, tasks, chunksize=300)
    img = pd.DataFrame([r[0] for r in res]); ann = pd.DataFrame([a for r in res for a in r[1]])
    existing = {f for d in IMG_DIRS if os.path.isdir(d) for f in os.listdir(d)}
    img["img_exists"] = img.file_name.isin(existing); ann["cat"] = ann.category_id.map(CAT)

    print("=== 라벨 수 / 디스크 이미지 존재 수 ===")
    print(img.groupby(["split", "kind"]).agg(n_json=("file_name", "size"), img_exists=("img_exists", "sum")))
    print("\n=== 이미지 해상도 ===\n", img.groupby(["width", "height"]).size())
    print("\n=== 클래스별 인스턴스 수 ===")
    t = ann.pivot_table(index="cat", columns="split", values="file_name", aggfunc="size", fill_value=0); t["total"] = t.sum(1)
    print(t.sort_values("total", ascending=False))
    ex = img[img.img_exists][["split", "kind", "file_name"]]
    ann_ex = ann.merge(ex, on=["split", "kind", "file_name"])
    tg = ann_ex[ann_ex.category_id.isin(TARGET)]
    print("\n=== 타깃 3종 (이미지가 있는 것만) 인스턴스 수 ===\n", tg.groupby(["split", "cat"]).size())
    print("타깃 포함 이미지 수:", tg.drop_duplicates(["split", "file_name"]).groupby("split").size().to_dict())
    print("\n=== 타깃 bbox 크기 (letterbox 640 기준 px) ===")
    for c in TARGET:
        s = tg[tg.category_id == c]; wl, hl = s.w * 640 / 3840, s.h * 640 / 3840
        print(f"{CAT[c]}: n={len(s)} median w={wl.median():.1f} h={hl.median():.1f}  <32^2 비율={((wl*hl) < 1024).mean()*100:.1f}%")
    meta = img.merge(tg.drop_duplicates(["split", "kind", "file_name"])[["split", "kind", "file_name"]])
    tr, va = set(meta[meta.split == "train"].Source_video), set(meta[meta.split == "val"].Source_video)
    print(f"\n=== 영상 수: train {len(tr)}, val {len(va)}, 겹침 {len(tr & va)} (공식 분할은 영상 단위 누수 있음) ===")
    for col in ["Location", "Collection_method", "Distance", "Transparency"]:
        print(f"\n-- {col} --\n", meta[col].value_counts(dropna=False).head(10))
