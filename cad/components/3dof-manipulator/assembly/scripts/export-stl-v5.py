# -*- coding: utf-8 -*-
"""v5 에서 바뀐 출력 부품 STL (스페이서)를 components/arm/version 5/ 에 내보낸다 (FreeCADCmd, 이미 있는 파일은 건너뜀).
하우징·뚜껑·어댑터는 v4 와 모양이 같아서 내보내지 않는다 (arm/version 4/ 의 STL 사용).
방향: 링크 = 판이 눕고 보스가 위, 브래킷 = 보스가 위(뒤집음), 스페이서 = 축을 세움(링크 쪽 평면이 베드, 케이스 쪽 파임이 위로 열림), 받침대 = 길이 축을 세움(끝면이 베드)."""
import os

import FreeCAD as App
import Mesh
import MeshPart

V = App.Vector
OUT = r"C:\geonhee\AllBlue\cad\components\arm\version 5"
arm = App.openDocument(os.path.join(OUT, "arm-mg996r-v5.FCStd"))
arm.recompute()
rep = open(os.path.join(OUT, "stl-export-report.txt"), "w", encoding="utf-8")


def orient(s, rot=None, center=True):
    s = s.copy()
    if rot:
        s.rotate(V(0, 0, 0), rot[0], rot[1])
    b = s.BoundBox
    s.translate(V(-(b.XMin + b.XMax) / 2 if center else 0, -(b.YMin + b.YMax) / 2 if center else 0, -b.ZMin))
    return s


# 스페이서 J2: 축 = +y, 케이스 쪽 파임이 낮은 y 끝. 파임이 위로 열리게(받침 없이 출력) y -> -z (Rot X -90).
ITEMS = [
    ("arm-spacer.stl", arm.Spacer_J2.Shape, (V(1, 0, 0), 90), "스페이서 (3개, Ø17, 링크 회전판에 접착)"),
]
for name, shp, rot, desc in ITEMS:
    p = os.path.join(OUT, name)
    if os.path.exists(p):
        rep.write("SKIP %s\n" % name); continue
    t = orient(shp, rot)
    m = MeshPart.meshFromShape(Shape=t, LinearDeflection=0.02, AngularDeflection=0.2)
    m.write(p)
    m2 = Mesh.Mesh(p)
    b = m2.BoundBox
    rep.write("%s | %s | facets %d solid %s manifold %s | %.1f x %.1f x %.1f | vol %.0f mm3\n" % (name, desc, m2.CountFacets, m2.isSolid(), not m2.hasNonManifolds(), b.XLength, b.YLength, b.ZLength, shp.Volume))
rep.close()
print("DONE")
