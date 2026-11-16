# -*- coding: utf-8 -*-
"""
전달용 패키지 재검증 (읽기 전용): STEP 을 다시 불러와 솔리드 유효성·크기·위치, 부품 개별 선택 가능 여부, source 사본의 상대 링크를 확인한다.
사용:  set CRE_OUT=<패키지 폴더> & FreeCADCmd verify-step.py     (생략 시 이 스크립트의 상위 폴더)
결과: <패키지>/verification-report.txt
"""
import json
import math
import os
import re

import FreeCAD as App
import Import
import Part

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:
    HERE = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\cad-review-export\scripts"
OUT = os.environ.get("CRE_OUT") or os.path.normpath(os.path.join(HERE, ".."))
exp = json.load(open(os.path.join(OUT, "expected.json"), encoding="utf-8"))
rep = open(os.path.join(OUT, "verification-report.txt"), "w", encoding="utf-8")


def w(s=""):
    rep.write(s + "\n"); rep.flush()


def com(sh):
    """솔리드별 부피 가중 무게중심 (Compound 는 CenterOfMass 속성이 없다)"""
    sol = sh.Solids
    if not sol:
        return sh.BoundBox.Center
    vt = sum(s.Volume for s in sol)
    c = App.Vector(0, 0, 0)
    for s in sol:
        c = c + s.CenterOfMass * s.Volume
    return c * (1.0 / vt)


def shapes_of(doc):
    res = []
    for o in doc.Objects:
        sh = getattr(o, "Shape", None)
        if sh is not None and not sh.isNull() and len(sh.Solids) > 0 and o.TypeId != "App::Part":
            res.append((o.Label, o, sh))
    return res


def step_text_info(path):
    t = open(path, encoding="utf-8", errors="replace").read()
    names = re.findall(r"PRODUCT\s*\(\s*'([^']*)'", t)
    return dict(schema=re.findall(r"FILE_SCHEMA\s*\(\s*\(\s*'([^']*)'", t), n_solid=len(re.findall(r"MANIFOLD_SOLID_BREP", t)),
                n_nauo=len(re.findall(r"NEXT_ASSEMBLY_USAGE_OCCURRENCE", t)), names=names,
                milli=".MILLI." in t and "LENGTH_UNIT" in t, size=len(t))


ok_all = True
w("== 전달 패키지 재검증 (%s)" % OUT)

# ------------------------------------------------------------------ 1. 조립 STEP
w("\n== 1. assembly/arm-assembly.step")
ap = os.path.join(OUT, "assembly", "arm-assembly.step")
ti = step_text_info(ap)
w("  스키마 %s, 길이 단위 mm(.MILLI.) %s, 솔리드(MANIFOLD_SOLID_BREP) %d, 조립 사용 관계(NAUO) %d" % (ti["schema"], ti["milli"], ti["n_solid"], ti["n_nauo"]))
named = [n for n in ti["names"] if n in exp["assembly"]]
w("  STEP 안 제품 이름 %d 개 중 기대 부품 이름과 일치 %d / %d: %s" % (len(ti["names"]), len(set(named)), len(exp["assembly"]),
                                                   "OK (CAD 에서 부품 이름으로 개별 선택 가능)" if set(named) == set(exp["assembly"]) else "불일치 있음"))
missing = sorted(set(exp["assembly"]) - set(ti["names"]))
if missing:
    w("  STEP 에 이름이 없는 부품: %s" % missing); ok_all = False
d = App.newDocument("reimp")
Import.insert(ap, d.Name)
d.recompute()
got = shapes_of(d)
w("  FreeCAD 로 다시 불러온 솔리드 객체 %d 개 (기대 %d)" % (len(got), len(exp["assembly"])))
by_label = {}
for lab, o, sh in got:
    by_label.setdefault(lab, []).append(sh)
rows = []
mx = dict(vol=0.0, com=0.0, bb=0.0)
for name, e in exp["assembly"].items():
    cand = by_label.get(name)
    if not cand:
        # 이름이 약간 다른 경우(접미사) 시도
        cand = next((v for k, v in by_label.items() if k.startswith(name)), None)
    if not cand:
        rows.append((name, "객체 없음")); ok_all = False; continue
    sh = Part.makeCompound(cand) if len(cand) > 1 else cand[0]
    bb = sh.BoundBox
    dv = abs(sh.Volume - e["volume"]) / max(e["volume"], 1.0)
    dc = (com(sh) - App.Vector(*e["com"])).Length
    db = max(abs(a - b) for a, b in zip([bb.XMin, bb.YMin, bb.ZMin, bb.XMax, bb.YMax, bb.ZMax], e["bbox"]))
    valid = all(s.isValid() for s in cand)
    ns = sum(len(s.Solids) for s in cand)
    mx["vol"] = max(mx["vol"], dv); mx["com"] = max(mx["com"], dc); mx["bb"] = max(mx["bb"], db)
    flag = "OK" if (valid and dv < 1e-4 and dc < 1e-3 and db < 1e-3 and ns == e["solids"]) else "확인 필요"
    if flag != "OK":
        ok_all = False
    rows.append((name, "유효 %s 솔리드 %d(기대 %d) 부피 오차 %.1e 무게중심 오차 %.1e mm BoundBox 오차 %.1e mm → %s" % (valid, ns, e["solids"], dv, dc, db, flag)))
for n, r in rows:
    w("    %-26s %s" % (n, r))
w("  최대 오차: 부피(상대) %.2e, 무게중심 %.2e mm, BoundBox %.2e mm (원본 홈 자세 전역 좌표와 비교 = 위치·방향 유지)" % (mx["vol"], mx["com"], mx["bb"]))

# ------------------------------------------------------------------ 2. 부품 STEP
w("\n== 2. parts/*.step")
for file, e in exp["parts"].items():
    pp = os.path.join(OUT, "parts", file + ".step")
    ti = step_text_info(pp)
    pd = App.newDocument("rp")
    Import.insert(pp, pd.Name)
    pd.recompute()
    g2 = shapes_of(pd)
    sh = Part.makeCompound([s for _, _, s in g2])
    bb = sh.BoundBox
    dv = abs(sh.Volume - e["volume"]) / max(e["volume"], 1.0)
    db = max(abs(a - b) for a, b in zip([bb.XMin, bb.YMin, bb.ZMin, bb.XMax, bb.YMax, bb.ZMax], e["bbox"]))
    valid = all(s.isValid() for _, _, s in g2)
    ns = len(sh.Solids)
    flag = "OK" if (valid and ns == e["solids"] and dv < 1e-4 and db < 1e-3) else "확인 필요"
    if flag != "OK":
        ok_all = False
    w("  %-36s 솔리드 %d(기대 %d) 유효 %s 부피 오차 %.1e BoundBox 오차 %.1e 크기 %.1f x %.1f x %.1f mm 제품 이름 %s → %s" % (
        file, ns, e["solids"], valid, dv, db, bb.XLength, bb.YLength, bb.ZLength, ti["names"][:2], flag))
    App.closeDocument(pd.Name)

# ------------------------------------------------------------------ 3. source 사본 (상대 링크)
w("\n== 3. source/ 사본이 상대 경로 링크로 열리는가 (원본 폴더가 아니라 이 패키지 안의 사본을 쓰는지)")
cp = os.path.join(OUT, "source", "assembly", "arm-concept.FCStd")
for dn in list(App.listDocuments()):
    App.closeDocument(dn)
sd = App.openDocument(cp)
sd.recompute()
for dn, dd in App.listDocuments().items():
    w("  열린 문서: %-16s %s" % (dn, dd.FileName))
inside = all(os.path.normcase(os.path.abspath(dd.FileName)).startswith(os.path.normcase(os.path.abspath(OUT))) for dd in App.listDocuments().values())
w("  모든 열린 문서가 패키지 안의 사본: %s" % inside)
bad = [(o.Name, o.State) for o in sd.Objects if "Invalid" in o.State or "Error" in str(o.State)]
w("  재계산 오류 객체: %s" % (bad or "없음"))
for n in ("L2_Part", "H2_Housing", "G_FingerA_Part"):
    o = sd.getObject(n)
    sh = o.LinkedObject.Shape if o.TypeId == "App::Link" else o.Shape
    w("  %s: 유효 %s 부피 %.1f" % (n, sh.isValid(), sh.Volume))
if bad or not inside:
    ok_all = False
w("\n종합: %s" % ("모두 통과" if ok_all else "확인 필요 항목 있음 (위 표시)"))
rep.close()
print("DONE", ok_all)
