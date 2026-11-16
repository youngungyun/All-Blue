# -*- coding: utf-8 -*-
"""v6 출력 부품 STL 5개(링크 L2·L3, 크랭크, 막대, J1 브래킷)를 components/arm/version 6/ 에 내보낸다 (FreeCADCmd, 이미 있는 파일은 건너뜀).
하우징·뚜껑·어댑터·스페이서는 v5 와 같아서 내보내지 않는다 (arm/version 5/ 의 STL 사용).
방향: 링크 = 판이 눕고 보스가 위, 브래킷 = 보스가 위(뒤집음), 스페이서 = 축을 세움(링크 쪽 평면이 베드, 케이스 쪽 파임이 위로 열림), 받침대 = 길이 축을 세움(끝면이 베드)."""
import os

import FreeCAD as App
import Mesh
import MeshPart

V = App.Vector
OUT = r"C:\geonhee\AllBlue\cad\components\arm\version 6"
arm = App.openDocument(os.path.join(OUT, "arm-mg996r-v6.FCStd"))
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
    ("arm-link-L2.stl", arm.L2_Part.Shape, (V(1, 0, 0), 90), "링크 L2 (1개): B 끝 보스가 아래 → 막대 아래에 지지대 필요"),
    ("arm-link-L3.stl", arm.L3_Part.Shape, (V(1, 0, 0), 90), "링크 L3 (1개): 판이 눕고 작은 기둥이 위"),
    ("arm-crank.stl", arm.K3_Part.Shape, (V(1, 0, 0), 90), "크랭크 (1개): 판이 눕고 보스·기둥이 위"),
    ("arm-rod.stl", arm.RD_Part.Shape, (V(1, 0, 0), 90), "막대 (1개): 판이 눕는다"),
    ("arm-j1-bracket.stl", arm.B1_Bracket.Shape, (V(1, 0, 0), 180), "J1 브래킷 (1개): 보스가 위(뒤집음), 고정판 날개 아래에 지지대 필요"),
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
