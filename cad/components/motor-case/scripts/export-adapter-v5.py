# -*- coding: utf-8 -*-
"""어댑터 v5 시험 출력용 STL 5개 (A3, B2, B3, C2, C3) 를 components/arm/version 5/ 에 내보낸다 (FreeCADCmd).
조합: A/B/C = row_d 7.05/7.15/7.25, 1/2/3 = lat 3.05/3.15/3.25. 문서(shaft-adapter-v5.FCStd)는 저장하지 않는다 (값 임시 변경 후 버림).
방향: 소켓 입구가 베드(z=0), 핀이 위. 베드 쪽 링(소켓 바깥)에 라벨을 깊이 0.4 로 새김 (바닥에서 읽히게 X 반전). 이미 있는 파일은 건너뜀."""
import os

import FreeCAD as App
import Mesh
import MeshPart
import Part

V = App.Vector
P = r"C:\geonhee\AllBlue\cad\components\motor-case\version 5\shaft-adapter-v5.FCStd"
OUT = r"C:\geonhee\AllBlue\cad\components\arm\version 5"
COMBOS = (("A3", 7.05, 3.25), ("B2", 7.15, 3.15), ("B3", 7.15, 3.25), ("C2", 7.25, 3.15), ("C3", 7.25, 3.25))
DEPTH, TXT_H = 0.4, 4.0
doc = App.openDocument(P)
sh = doc.Params
cell = {}
for c in sh.getUsedCells():
    if c.startswith("A"):
        cell[sh.getContents(c).lstrip("'")] = "B" + c[1:]


def label_solid(text):
    wires = Part.makeWireString(text, "C:/Windows/Fonts/", "arialbd.ttf", TXT_H, 0.3)
    faces = [Part.makeFace(ws, "Part::FaceMakerBullseye") for ws in wires if ws]
    comp = Part.makeCompound(faces)
    bb = comp.BoundBox
    comp.translate(V(-(bb.XMin + bb.XMax) / 2, -6.5 - (bb.YMin + bb.YMax) / 2, 0))
    sol = comp.extrude(V(0, 0, DEPTH + 0.2))
    m = App.Matrix(); m.A11 = -1
    sol = sol.transformed(m)
    sol.translate(V(0, 0, -0.2))
    return sol


rep = open(os.path.join(OUT, "adapter-v5-export-report.txt"), "w", encoding="utf-8")
for name, rd, lt in COMBOS:
    p = os.path.join(OUT, "shaft-adapter-v5-%s.stl" % name)
    if os.path.exists(p):
        rep.write("SKIP %s\n" % name); continue
    sh.set(cell["row_d"], "=%.2f mm" % rd); sh.set(cell["lat"], "=%.2f mm" % lt)
    doc.recompute()
    s = doc.Adapter.Shape.copy().cut(label_solid(name))
    m = MeshPart.meshFromShape(Shape=s, LinearDeflection=0.02, AngularDeflection=0.2)
    m.write(p)
    m2 = Mesh.Mesh(p)
    b = m2.BoundBox
    rep.write("%s | row_d %.2f lat %.2f | valid %s solids %d vol %.0f | facets %d solid %s manifold %s | %.1f x %.1f x %.1f\n" % (
        name, rd, lt, s.isValid(), len(s.Solids), s.Volume, m2.CountFacets, m2.isSolid(), not m2.hasNonManifolds(), b.XLength, b.YLength, b.ZLength))
rep.close()
print("DONE")
