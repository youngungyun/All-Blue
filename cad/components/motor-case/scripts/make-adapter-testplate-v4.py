# -*- coding: utf-8 -*-
"""어댑터 핀 간격 시험판: row_d × lat 3×3 = 9개 원판을 한 판에 배치한 STL 을 만든다 (FreeCADCmd).
  행 A,B,C = row_d (가운데 핀의 중심 거리) 7.05 / 7.15 / 7.25 mm,  열 1,2,3 = lat (바깥 핀의 옆 거리) 3.05 / 3.15 / 3.25 mm.  B2 = 현재 v4 값(7.15 / 3.15).
각 원판 바닥(베드 면)에 '라벨'(예 B2)을 깊이 0.5 mm 로 새긴다. 뒤집어서 바닥을 보면 글자가 바로 읽히도록 X 반전해서 새김.
출력: components/arm/version 4/adapter-testplate-9.stl, 시험 확인용으로 shaft-adapter-v4.FCStd 에 TestPlate9 (정적 복사본) 추가. 이미 있으면 중단.
나머지 치수는 shaft-adapter-v4 Params (td_t, ad_od, pin_d, pin_len, pin_embed, scr_hole_d, recess_d, recess_depth) 를 읽는다."""
import os

import FreeCAD as App
import Mesh
import MeshPart
import Part

V = App.Vector
D = r"C:\geonhee\AllBlue\cad\components"
AD = os.path.join(D, "motor-case", "version 4", "shaft-adapter-v4.FCStd")
OUT = os.path.join(D, "arm", "version 4", "adapter-testplate-9.stl")
if os.path.exists(OUT):
    raise RuntimeError("이미 파일이 있습니다: " + OUT)
doc = App.openDocument(AD)
if doc.getObject("TestPlate9"):
    raise RuntimeError("TestPlate9 가 이미 있습니다")
sh = doc.Params
g = lambda n: sh.get(n).Value
td_t, ad_od, pin_d, pin_len, pin_embed = g("td_t"), g("ad_od"), g("pin_d"), g("pin_len"), g("pin_embed")
scr_hole_d, recess_d, recess_depth = g("scr_hole_d"), g("recess_d"), g("recess_depth")
ROWS = (("A", 7.05), ("B", 7.15), ("C", 7.25))
COLS = (("1", 3.05), ("2", 3.15), ("3", 3.25))
PITCH = 25.0
DEPTH = 0.5
TXT_H = 4.0


def label_solid(text):
    """텍스트를 XY 평면(아래에서 봤을 때 읽히게 X 반전), 중심 (0,-6.5), z 0 ~ DEPTH 로 압출"""
    wires = Part.makeWireString(text, "C:/Windows/Fonts/", "arialbd.ttf", TXT_H, 0.3)
    faces = []
    for ws in wires:
        if not ws:
            continue
        f = Part.makeFace(ws, "Part::FaceMakerBullseye")
        faces.append(f)
    comp = Part.makeCompound(faces)
    bb = comp.BoundBox
    comp.translate(V(-(bb.XMin + bb.XMax) / 2, -6.5 - (bb.YMin + bb.YMax) / 2, 0))
    sol = comp.extrude(V(0, 0, DEPTH + 0.2))
    # 아래(−z)에서 읽히게 X 반전: x -> -x
    m = App.Matrix(); m.A11 = -1
    sol2 = sol.transformed(m)
    sol2.translate(V(0, 0, -0.2))
    return sol2


def disc(row_d, lat, text):
    s = Part.makeCylinder(ad_od / 2, td_t)
    s = s.cut(Part.makeCylinder(scr_hole_d / 2, td_t + 2, V(0, 0, -1)))
    s = s.cut(Part.makeCylinder(recess_d / 2, recess_depth + 1, V(0, 0, td_t - recess_depth)))
    pins = []
    for rot in (0, 90, 180, 270):
        for off in (0.0, lat, -lat):
            if rot == 0:
                x, y = row_d, off
            elif rot == 90:
                x, y = -off, row_d
            elif rot == 180:
                x, y = -row_d, -off
            else:
                x, y = off, -row_d
            pins.append(Part.makeCylinder(pin_d / 2, pin_len + pin_embed, V(x, y, td_t - pin_embed)))
    for p in pins:
        s = s.fuse(p)
    s = s.cut(label_solid(text))
    return s.removeSplitter()


parts = []
rep = []
for ri, (rl, rd) in enumerate(ROWS):
    for ci, (cl, lt) in enumerate(COLS):
        d = disc(rd, lt, rl + cl)
        d.translate(V((ci - 1) * PITCH, (1 - ri) * PITCH, 0))
        parts.append(d)
        rep.append("%s%s: row_d %.2f lat %.2f | valid %s vol %.0f" % (rl, cl, rd, lt, d.isValid(), d.Volume))
plate = Part.makeCompound(parts)
bb = plate.BoundBox
m = MeshPart.meshFromShape(Shape=plate, LinearDeflection=0.02, AngularDeflection=0.2)
m.write(OUT)
m2 = Mesh.Mesh(OUT)
print("\n".join(rep))
print("plate bbox %.1f x %.1f x %.1f | facets %d solid %s manifold %s" % (bb.XLength, bb.YLength, bb.ZLength, m2.CountFacets, m2.isSolid(), not m2.hasNonManifolds()))
o = doc.addObject("Part::Feature", "TestPlate9")
o.Shape = plate
o.Label = "[시험판 9개] A~C = row_d 7.05/7.15/7.25, 1~3 = lat 3.05/3.15/3.25 (정적 복사본)"
doc.recompute()
doc.save()
print("SAVED", OUT)
