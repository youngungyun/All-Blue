# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — A3 간섭 샘플링: 하우징·링크·브릿지·브래킷 (PRD-12)

별도 프로세스(FreeCADCmd)에서 arm-concept.FCStd 를 읽기만 한다 (저장 안 함).
  "C:\\Program Files\\FreeCAD 1.1\\bin\\FreeCADCmd.exe" arm_sweep_a3.py

부품 그룹 (같은 그룹 안의 부품은 서로 고정):
  G0 본체 쪽(고정):   L0 브래킷, H1
  G1 (q1):           L1, J2 브릿지(P2), H2
  G2 (q1, q2):       L2, J3 브릿지(P3), H3
  G3 (q1, q2, q3):   L3, H4
하우징은 '하우징 + IF01 탭 자리(설계 전 임시 크기)' 로 검사한다.
판정: 거리 0 이면서 겹친 부피 > 1 mm³ → 간섭. 거리 0 + 부피 ≈ 0 → 접촉(설계된 접촉 포함).
"""
import itertools
import math
import os
import sys
import time

import FreeCAD as App
import Part

try:
    _D = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _D = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts"
doc = App.openDocument(os.path.normpath(os.path.join(_D, "..", "arm-concept.FCStd")))
P = doc.Params
VOL_TOL = 1.0


def set_pose(q1, q2, q3):
    P.set("j1_deg", "=%s deg" % q1)
    P.set("j2_deg", "=%s deg" % q2)
    P.set("j3_deg", "=%s deg" % q3)
    doc.recompute()


def parent_part(o):
    return [p for p in doc.Objects if p.TypeId == "App::Part" and o in p.Group][0]


def gshape(name):
    o = doc.getObject(name)
    if o.TypeId == "App::Link":
        sh = o.LinkedObject.Shape.copy()
        sh.Placement = parent_part(o).getGlobalPlacement().multiply(o.Placement).multiply(o.LinkedObject.Shape.Placement)
        return sh
    sh = o.Shape.copy()
    sh.Placement = o.getGlobalPlacement()
    return sh


def housing(n):
    h = gshape("H%d_Housing" % n)
    return Part.makeCompound([h, gshape("IF01_TabZone_J%d_P" % n), gshape("IF01_TabZone_J%d_M" % n)])


PARTS = {  # 이름 → (그룹, 만드는 함수)
    "L0": (0, lambda: gshape("L0_BaseBracket")), "H1": (0, lambda: housing(1)),
    "L1": (1, lambda: gshape("L1_Part")), "P2": (1, lambda: gshape("J2_PivotBridge")), "H2": (1, lambda: housing(2)),
    "L2": (2, lambda: gshape("L2_Part")), "P3": (2, lambda: gshape("J3_PivotBridge")), "H3": (2, lambda: housing(3)),
    "L3": (3, lambda: gshape("L3_Part")), "H4": (3, lambda: housing(4)),
}
NAMES = list(PARTS)
GROUP = {n: PARTS[n][0] for n in NAMES}
hull_o = doc.getObject("Hull_Ref")
HULL = hull_o.Shape.copy()
HULL.Placement = hull_o.Placement


def dist_vol(a, b):
    bb1, bb2 = a.BoundBox, b.BoundBox
    gx = max(bb1.XMin - bb2.XMax, bb2.XMin - bb1.XMax, 0)
    gy = max(bb1.YMin - bb2.YMax, bb2.YMin - bb1.YMax, 0)
    gz = max(bb1.ZMin - bb2.ZMax, bb2.ZMin - bb1.ZMax, 0)
    lower = math.sqrt(gx * gx + gy * gy + gz * gz)
    if lower > 60:
        return lower, 0.0
    d = a.distToShape(b)[0]
    if d > 1e-6:
        return d, 0.0
    return 0.0, a.common(b).Volume


REC = {}  # (A, B) → dict(min, pose, hits, touch, total, maxvol)


def rec(a, b, d, vol, pose):
    r = REC.setdefault((a, b), dict(min=1e9, pose=None, hits=0, touch=0, total=0, maxvol=0.0))
    r["total"] += 1
    if d <= 1e-6:
        if vol > VOL_TOL:
            r["hits"] += 1
            r["maxvol"] = max(r["maxvol"], vol)
        else:
            r["touch"] += 1
    if d < r["min"]:
        r["min"], r["pose"] = d, pose


def check_pairs(pairs, pose, shapes):
    for a, b in pairs:
        d, v = dist_vol(shapes[a], shapes[b])
        rec(a, b, d, v, pose)


def all_pairs():
    return [(a, b) for a, b in itertools.combinations(NAMES, 2)]


def pairs_by_groups(gset):
    return [(a, b) for a, b in all_pairs() if GROUP[a] != GROUP[b] and (GROUP[a], GROUP[b]) in gset or (GROUP[b], GROUP[a]) in gset and GROUP[a] != GROUP[b]]


def frange(a, b, s):
    v = a
    while v <= b + 1e-9:
        yield v
        v += s


def hull_check(pose, shapes):
    for n in NAMES:
        if n == "L0":
            continue  # 브래킷 판은 본체 접선에 닿는 설계 (평판 vs 원통)
        d, v = dist_vol(shapes[n], HULL)
        rec("hull", n, d, v, pose)


t0 = time.time()
# (0) 같은 그룹(고정 관계) — 홈 자세에서 한 번: 설계된 접촉 쌍 + 의도치 않은 겹침 확인
set_pose(0, 0, 0)
sh = {n: PARTS[n][1]() for n in NAMES}
same = [(a, b) for a, b in all_pairs() if GROUP[a] == GROUP[b]]
check_pairs(same, (0, 0, 0), sh)
print("stage0 done %.0fs" % (time.time() - t0)); sys.stdout.flush()
# (1) q1 = 0, q2 × q3 격자 → G1–G2, G2–G3, G1–G3
cross123 = [(a, b) for a, b in all_pairs() if GROUP[a] != GROUP[b] and GROUP[a] > 0 and GROUP[b] > 0]
for q2 in frange(0, 90, 15):
    for q3 in frange(0, 135, 5):
        set_pose(0, q2, q3)
        sh = {n: PARTS[n][1]() for n in NAMES}
        check_pairs(cross123, (0, q2, q3), sh)
        if q3 in (0, 45, 90, 135) and q2 in (0, 45, 90):
            hull_check((0, q2, q3), sh)
print("stage1 done %.0fs" % (time.time() - t0)); sys.stdout.flush()
# (2) G0 와의 쌍: q1 × q2 × q3 (거친 격자)
cross0 = [(a, b) for a, b in all_pairs() if GROUP[a] == 0 and GROUP[b] > 0 or GROUP[b] == 0 and GROUP[a] > 0]
for q1 in (-90, -45, 0, 45, 90):
    for q2 in (0, 45, 90):
        for q3 in (0, 45, 90, 135):
            set_pose(q1, q2, q3)
            sh = {n: PARTS[n][1]() for n in NAMES}
            check_pairs(cross0, (q1, q2, q3), sh)
            if q1 != 0:
                hull_check((q1, q2, q3), sh)
print("stage2 done %.0fs" % (time.time() - t0)); sys.stdout.flush()
# (3) 외형 범위 (모든 부품, 주요 자세)
ext = {}
for pose in ((0, 0, 0), (0, 30, 60), (0, 90, 0), (0, 0, 135), (0, 90, 135), (90, 0, 0), (-90, 90, 135)):
    set_pose(*pose)
    bbs = [PARTS[n][1]().BoundBox for n in NAMES]
    ext[pose] = (min(b.XMin for b in bbs), max(b.XMax for b in bbs), min(b.YMin for b in bbs), max(b.YMax for b in bbs),
                 min(b.ZMin for b in bbs), max(b.ZMax for b in bbs))
set_pose(0, 0, 0)

print("\n=== 간섭 (겹친 부피 > %.0f mm3) ===" % VOL_TOL)
any_hit = False
for (a, b), r in sorted(REC.items()):
    if r["hits"]:
        any_hit = True
        print("COLLISION %-4s %-4s hits=%d/%d maxvol=%.1f mm3 first/min pose=%s" % (a, b, r["hits"], r["total"], r["maxvol"], r["pose"]))
if not any_hit:
    print("없음")
print("\n=== 접촉(거리 0, 부피 0) - 설계된 접촉 포함 ===")
for (a, b), r in sorted(REC.items()):
    if r["touch"] and not r["hits"]:
        print("touch %-4s %-4s %d/%d" % (a, b, r["touch"], r["total"]))
print("\n=== 가장 가까운 쌍 (간격 > 0, mm) 하위 30 ===")
rows = [(r["min"], a, b, r["pose"], r["total"]) for (a, b), r in REC.items() if r["min"] > 1e-6]
for d, a, b, pose, tot in sorted(rows)[:30]:
    print("%-4s %-4s min=%7.2f at (q1,q2,q3)=%s  (%d 샘플)" % (a, b, d, pose, tot))
print("\n=== 외형 범위 (x0, x1, y0, y1, z0, z1) ===")
for pose, e in ext.items():
    print(pose, tuple(round(v, 1) for v in e))
print("elapsed %.0fs" % (time.time() - t0))
