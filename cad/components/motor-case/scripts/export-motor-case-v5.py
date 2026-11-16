# -*- coding: utf-8 -*-
"""모터케이스 v5 하우징·뚜껑 STL 2개를 components/arm/version 5/ 에 내보낸다 (FreeCADCmd, 이미 있는 파일은 건너뜀).
방향은 v4 와 같음: 하우징 = 앞면(Z=0)이 베드, 뚜껑 = 판이 베드(X 축 180° 뒤집음)."""
import os

import FreeCAD as App
import Mesh
import MeshPart

V = App.Vector
C = r"C:\geonhee\AllBlue\cad\components"
OUT = os.path.join(C, "arm", "version 5")
mc = App.openDocument(os.path.join(C, "motor-case", "version 5", "motor-case-v5.FCStd"))
mc.recompute()
rep = open(os.path.join(OUT, "motor-case-v5-export-report.txt"), "w", encoding="utf-8")


def orient(s, rot=None):
    s = s.copy()
    if rot:
        s.rotate(V(0, 0, 0), rot[0], rot[1])
    s.translate(V(0, 0, -s.BoundBox.ZMin))
    return s


ITEMS = [
    ("motor-case-v5-housing.stl", mc.Housing_Body.Shape, None, "하우징 (3개)"),
    ("motor-case-v5-lid.stl", mc.Housing_Lid.Shape, (V(1, 0, 0), 180), "뚜껑 (3개)"),
]
for name, shp, rot, desc in ITEMS:
    p = os.path.join(OUT, name)
    if os.path.exists(p):
        rep.write("SKIP %s\n" % name); continue
    m = MeshPart.meshFromShape(Shape=orient(shp, rot), LinearDeflection=0.02, AngularDeflection=0.2)
    m.write(p)
    m2 = Mesh.Mesh(p)
    b = m2.BoundBox
    rep.write("%s | %s | facets %d solid %s manifold %s | %.1f x %.1f x %.1f | vol %.0f mm3\n" % (name, desc, m2.CountFacets, m2.isSolid(), not m2.hasNonManifolds(), b.XLength, b.YLength, b.ZLength, shp.Volume))
rep.close()
print("DONE")
