# -*- coding: utf-8 -*-
"""arm-mg996r-v7.FCStd 회전 범위 겹침 검사 (읽기 전용, 저장 안 함).
환경변수 J1S=j1 값들(쉼표), 기본 격자 j2 ∈ {0,45,90} × j3 ∈ {0,45,90,135}. REPORT_OUT 파일에 한 줄씩 추가. 겹침 > 0.5 mm3 만 기록."""
import itertools
import os

import FreeCAD as App
import Part

ASM = r"C:\geonhee\AllBlue\cad\components\arm\version 7"
J1S = [float(v) for v in os.environ.get("J1S", "0").split(",")]
J2S = [float(v) for v in os.environ.get("J2S", "0,45,90").split(",")]
J3S = [float(v) for v in os.environ.get("J3S", "0,45,90,135").split(",")]
J4S = [float(v) for v in os.environ.get("J4S", "0,25,50").split(",")]
out = open(os.environ["REPORT_OUT"], "a", encoding="utf-8")
doc = App.openDocument(os.path.join(ASM, "arm-mg996r-v7.FCStd"))
sh = doc.Params


def gplace(o):
    p = o.getParentGeoFeatureGroup()
    return (gplace(p) if p else App.Placement()) * o.Placement


def gs(o):
    s = Part.getShape(o) if o.TypeId == "App::Link" else o.Shape
    return s.copy().transformed((gplace(o) * o.Placement.inverse()).toMatrix())


def vol(a, b):
    if not a.BoundBox.intersect(b.BoundBox):
        return 0.0
    try:
        return a.common(b).Volume
    except Exception:
        return float("nan")


NAMES = {"H1": ("H1_Body", "H1_Lid"), "H2": ("H2_Body", "H2_Lid"), "H3": ("H3_Body", "H3_Lid"), "H4": ("H4_Body", "H4_Lid")}
SINGLE = {"L0": "L0_Cradle", "Hull": "Hull_Ref", "B1": "B1_Bracket", "L2": "L2_Part", "L3": "L3_Part", "BoltJ1": "Bolts_J1", "BoltJ2": "Bolts_J2", "BoltH3": "Bolts_H3", "K3": "K3_Part", "RD": "RD_Part", "PinB": "Pin_B", "PinC": "Pin_C", "PinD": "Pin_D", "SpB": "Spacer_B", "J4": "J4_Part", "BoltH4": "Bolts_H4", "SpJ4": "Spacer_J4", "PinJ4": "Pin_J4", "Rod4": "G_Rod", "Slider": "Slider_Part", "T1": "Tine_1", "T2": "Tine_2", "T3": "Tine_3", "LK1": "Link_1", "LK2": "Link_2", "LK3": "Link_3",
          "SpJ1": "Spacer_J1", "SpJ2": "Spacer_J2", "SpJ3": "Spacer_J3", "PinJ1": "Pin_J1", "PinJ2": "Pin_J2", "PinJ3": "Pin_J3"}
# 설계상 접촉(겹침이 아님)하는 쌍은 겹침 0 이어야 정상이므로 제외하지 않는다. 같은 강체끼리(핀 ↔ 자기 링크)만 제외
SAME = {frozenset(("PinJ1", "B1")), frozenset(("PinJ2", "L2")), frozenset(("PinJ3", "K3")), frozenset(("PinB", "L2")), frozenset(("PinC", "K3")), frozenset(("PinD", "L3")), frozenset(("PinJ4", "J4"))}
n = 0
bad = 0
CLR = [("Hull", "H1"), ("Hull", "B1"), ("Hull", "L2"), ("Hull", "L3"), ("Hull", "H2"), ("Hull", "H3"), ("L0", "B1"), ("L0", "L2"), ("L0", "L3"), ("L0", "H2"), ("BoltJ1", "B1"), ("BoltJ2", "L2"), ("BoltH3", "K3"), ("RD", "H3"), ("RD", "H2"), ("RD", "B1"), ("K3", "B1"), ("K3", "L2"), ("J4", "H4"), ("T1", "H4"), ("T2", "H4"), ("T3", "H4"), ("T1", "L3"), ("T2", "L3"), ("T3", "L3"), ("T1", "T2"), ("T2", "T3"), ("T1", "T3"), ("Rod4", "L3"), ("Slider", "L3"), ("Slider", "H4"), ("H4", "H1"), ("H4", "H2"), ("H4", "H3"), ("H4", "B1"), ("H4", "L2"), ("H4", "RD"), ("H4", "K3"), ("T1", "H3"), ("T2", "H3"), ("T3", "H3"), ("T1", "L2"), ("T2", "L2"), ("T3", "L2"), ("L3", "B1"), ("L3", "H2"), ("L3", "H1"), ("H3", "B1"), ("H3", "H2"), ("H3", "H1"), ("L2", "H2"), ("L2", "B1"), ("B1", "H1")]
MIN = {}
LOW = [1e9]
for j1, j2, j3, j4 in itertools.product(J1S, J2S, J3S, J4S):
    for a, v in (("j1_deg", j1), ("j2_deg", j2), ("j3_deg", j3), ("j4_deg", j4)):
        sh.set(sh.getCellFromAlias(a), "=%g deg" % v)
    doc.recompute()
    P = {}
    for k, (b, l) in NAMES.items():
        P[k] = gs(doc.getObject(b)).fuse(gs(doc.getObject(l)))
    for k, nm in SINGLE.items():
        P[k] = gs(doc.getObject(nm))
    hits = []
    for a, b in itertools.combinations(P.keys(), 2):
        if frozenset((a, b)) in SAME:
            continue
        v = vol(P[a], P[b])
        if v > 0.5:
            hits.append("%s↔%s %.0f" % (a, b, v))
    for a, b in CLR:
        try:
            d = P[a].distToShape(P[b])[0]
        except Exception:
            d = float('nan')
        if (a, b) not in MIN or d < MIN[(a, b)][0]:
            MIN[(a, b)] = (d, (j1, j2, j3, j4))
    low = min(P[k].BoundBox.ZMin for k in P if k != 'Hull')
    LOW[0] = min(LOW[0], low)
    n += 1
    if hits:
        bad += 1
    out.write("j1/j2/j3/j4 = %g/%g/%g/%g : %s\n" % (j1, j2, j3, j4, "겹침 없음" if not hits else "; ".join(hits)))
    out.flush()
for (a, b), (d, pz) in MIN.items():
    out.write("  최소 간격 %s ↔ %s: %.2f mm (자세 %s)\n" % (a, b, d, pz))
out.write("  가장 낮은 z (전 자세 최소): %.1f mm\n" % LOW[0])
out.write("(이 실행) 자세 %d개 중 겹침 있는 자세 %d개\n" % (n, bad))
out.close()
