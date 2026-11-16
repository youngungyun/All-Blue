# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — 관절각 격자 샘플링: 하우징 간섭 / 본체 간격 / 외형 범위 (PRD-12 A2)

별도 프로세스(FreeCADCmd)에서 arm-concept.FCStd 를 열어 읽기만 한다 (저장 안 함).
  "C:\\Program Files\\FreeCAD 1.1\\bin\\FreeCADCmd.exe" arm_sweep.py

검사 대상: H1~H4 (PRD-04 S1 하우징 외형) 두 가지 — ① 하우징만, ② 하우징 + IF01 탭 자리(설계 전, 임시 크기)
쌍별 격자 (상대 자세가 의존하는 관절만 돌려서 계산량을 줄임):
  H2–H3 : q2          H3–H4 : q3          H2–H4 : q2 × q3        (q1 은 영향 없음 → q1 = 0)
  H1–H2 : q1          H1–H3 : q1 × q2     H1–H4 : q1 × q2 × q3    본체(hull) : 모든 하우징
거리 0 이하 = 간섭. 결과는 stdout 에 출력한다.
"""
import itertools
import math
import os
import sys
import time

import FreeCAD as App

try:
    _D = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _D = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts"
PATH = os.path.normpath(os.path.join(_D, "..", "arm-concept.FCStd"))

doc = App.openDocument(PATH)
P = doc.Params


def set_pose(q1, q2, q3):
    P.set("j1_deg", "=%s deg" % q1)
    P.set("j2_deg", "=%s deg" % q2)
    P.set("j3_deg", "=%s deg" % q3)
    doc.recompute()


def parent_part(o):
    return [p for p in doc.Objects if p.TypeId == "App::Part" and o in p.Group][0]


def global_shape(o):
    if o.TypeId == "App::Link":
        sh = o.LinkedObject.Shape.copy()
        sh.Placement = parent_part(o).getGlobalPlacement().multiply(o.Placement).multiply(o.LinkedObject.Shape.Placement)
        return sh
    sh = o.Shape.copy()
    sh.Placement = o.getGlobalPlacement()
    return sh


def housing_shapes():
    """n → (하우징만, 하우징 + 탭 자리)"""
    import Part
    out = {}
    for n in (1, 2, 3, 4):
        h = global_shape(doc.getObject("H%d_Housing" % n))
        tabs = [global_shape(doc.getObject("IF01_TabZone_J%d_%s" % (n, s))) for s in ("P", "M")]
        out[n] = (h, Part.makeCompound([h] + tabs))
    return out


def dist(a, b):
    if a.BoundBox.intersect(b.BoundBox) is False:
        # 상자 간격이 크면 정확한 계산을 생략하고 하한만 기록
        bb1, bb2 = a.BoundBox, b.BoundBox
        gx = max(bb1.XMin - bb2.XMax, bb2.XMin - bb1.XMax, 0)
        gy = max(bb1.YMin - bb2.YMax, bb2.YMin - bb1.YMax, 0)
        gz = max(bb1.ZMin - bb2.ZMax, bb2.ZMin - bb1.ZMax, 0)
        lower = math.sqrt(gx * gx + gy * gy + gz * gz)
        if lower > 60:
            return lower
    return a.distToShape(b)[0]


PAIRS = {}  # (이름, 변형) → [최소거리, 자세, 간섭 횟수, 총 횟수]


def record(name, variant, d, pose):
    r = PAIRS.setdefault((name, variant), [1e9, None, 0, 0])
    r[3] += 1
    if d <= 1e-6:
        r[2] += 1
    if d < r[0]:
        r[0], r[1] = d, pose


def check(pairs, pose, shapes, hull):
    for name in pairs:
        if name == "hull":
            for n in (1, 2, 3, 4):
                for vi, v in enumerate(("housing", "housing+tabs")):
                    record("hull-H%d" % n, v, dist(shapes[n][vi], hull), pose)
        else:
            a, b = int(name[1]), int(name[4])
            for vi, v in enumerate(("housing", "housing+tabs")):
                record(name, v, dist(shapes[a][vi], shapes[b][vi]), pose)


def frange(a, b, s):
    v = a
    while v <= b + 1e-9:
        yield v
        v += s


t0 = time.time()
hull_o = doc.getObject("Hull_Ref")
hull = hull_o.Shape.copy()
hull.Placement = hull_o.Placement
# (1) q1 = 0 에서 q2 × q3 격자 → H2–H3, H3–H4, H2–H4
for q2 in frange(0, 90, 10):
    for q3 in frange(0, 135, 5):
        set_pose(0, q2, q3)
        sh = housing_shapes()
        check(["H2-H3", "H3-H4", "H2-H4"], (0, q2, q3), sh, hull)
        if q3 in (0, 45, 90, 135) and q2 in (0, 30, 60, 90):
            check(["hull"], (0, q2, q3), sh, hull)
print("stage1 done %.0fs" % (time.time() - t0)); sys.stdout.flush()
# (2) H1 관련: q1 × q2 × q3 (거친 격자)
for q1 in (-90, -45, 0, 45, 90):
    for q2 in (0, 45, 90):
        for q3 in (0, 45, 90, 135):
            set_pose(q1, q2, q3)
            sh = housing_shapes()
            pairs = ["H1-H2"] if (q2, q3) == (0, 0) else []
            pairs += ["H1-H3", "H1-H4", "hull"] if q1 in (-90, 0, 90) else ["H1-H3", "H1-H4"]
            check(pairs, (q1, q2, q3), sh, hull)
print("stage2 done %.0fs" % (time.time() - t0)); sys.stdout.flush()
# (3) 외형 범위: 하우징만, 주요 자세
extents = {}
for pose in ((0, 0, 0), (0, 30, 60), (0, 90, 0), (0, 0, 135), (0, 90, 135), (90, 0, 0), (-90, 90, 135)):
    set_pose(*pose)
    sh = housing_shapes()
    bbs = [sh[n][1].BoundBox for n in (1, 2, 3, 4)]
    extents[pose] = (min(b.XMin for b in bbs), max(b.XMax for b in bbs), min(b.YMin for b in bbs), max(b.YMax for b in bbs),
                     min(b.ZMin for b in bbs), max(b.ZMax for b in bbs))
set_pose(0, 0, 0)

print("\n=== 최소 거리 (mm, <=0 간섭) ===")
for (name, variant), (d, pose, hits, total) in sorted(PAIRS.items()):
    print("%-9s %-13s min=%8.2f at (q1,q2,q3)=%s  collisions=%d/%d" % (name, variant, d, pose, hits, total))
print("\n=== 하우징+탭 자리 외형 범위 (x0, x1, y0, y1, z0, z1) ===")
for pose, e in extents.items():
    print(pose, tuple(round(v, 1) for v in e))
print("elapsed %.0fs" % (time.time() - t0))
