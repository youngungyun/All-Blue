# -*- coding: utf-8 -*-
"""v7 에서 새로 필요한 출력 부품 STL 을 components/arm/version 7/ 에 내보낸다 (FreeCADCmd, 이미 있는 파일은 건너뜀).
L3(갈고리 뒷벽 포함), 그리퍼 크랭크, 그리퍼 막대, 슬라이더, 손가락 1개, 링크 판 1장, 링크 L2, J3 크랭크, J3 막대 (v7 컴팩트: L2 70, L3 65, 크랭크 20, 손가락 55).
방향: L3 = -y 가 위(뒤집음, 지지대 필요), 크랭크·막대 = 판이 눕고 보스가 위, 슬라이더 = 귀 쪽 앞면이 베드(막대 포크가 위), 손가락·링크 판 = 평평."""
import os

import FreeCAD as App
import Mesh
import MeshPart

V = App.Vector
OUT = r"C:\geonhee\AllBlue\cad\components\arm\version 7"
arm = App.openDocument(os.path.join(OUT, "arm-mg996r-v7.FCStd"))
arm.recompute()
rep = open(os.path.join(OUT, "stl-export-report.txt"), "w", encoding="utf-8")


def orient(s, rot=None, center=True):
    s = s.copy()
    if rot:
        s.rotate(V(0, 0, 0), rot[0], rot[1])
    b = s.BoundBox
    s.translate(V(-(b.XMin + b.XMax) / 2 if center else 0, -(b.YMin + b.YMax) / 2 if center else 0, -b.ZMin))
    return s


link_all = arm.Link_1.Shape
plate = max(link_all.Solids, key=lambda x: x.CenterOfMass.z)       # 두 장 중 t > 0 쪽 한 장
ITEMS = [
    ("arm-link-L3-claw.stl", arm.L3_Part.Shape, (V(1, 0, 0), 180), "L3 + 갈고리 뒷벽 (1개): -y 가 위, 지지대 필요"),
    ("arm-grip-crank.stl", arm.J4_Part.Shape, (V(1, 0, 0), 90), "그리퍼 크랭크 (1개): 판이 눕고 보스가 위"),
    ("arm-grip-rod.stl", arm.G_Rod.Shape, (V(1, 0, 0), 90), "그리퍼 막대 (1개): 판이 눕는다"),
    ("arm-grip-slider.stl", arm.Slider_Part.Shape, (V(0, 1, 0), 90), "슬라이더 (1개): 앞면(귀 쪽)이 베드, 막대 포크가 위"),
    ("arm-grip-tine.stl", arm.Tine_1.Shape, None, "손가락 (3개): 평평하게 눕는다"),
    ("arm-grip-link-plate.stl", plate, None, "링크 판 (6장 = 링크 3개 x 2장): 평평하게 눕는다"),
    ("arm-link-L2.stl", arm.L2_Part.Shape, (V(1, 0, 0), 90), "링크 L2 (1개): 70 mm, B 끝 보스가 아래 -> 막대 아래에 지지대 필요"),
    ("arm-crank.stl", arm.K3_Part.Shape, (V(1, 0, 0), 90), "J3 크랭크 (1개): 20 mm, 판이 눕고 보스가 위"),
    ("arm-rod.stl", arm.RD_Part.Shape, (V(1, 0, 0), 90), "J3 막대 (1개): 70 mm, 판이 눕는다"),
]
for name, shp, rot, desc in ITEMS:
    p = os.path.join(OUT, name)
    if os.path.exists(p):
        rep.write("SKIP %s\n" % name); continue
    t = orient(shp, rot, True)
    m = MeshPart.meshFromShape(Shape=t, LinearDeflection=0.02, AngularDeflection=0.2)
    m.write(p)
    m2 = Mesh.Mesh(p)
    b = m2.BoundBox
    rep.write("%s | %s | facets %d solid %s manifold %s | %.1f x %.1f x %.1f | vol %.0f mm3\n" % (name, desc, m2.CountFacets, m2.isSolid(), not m2.hasNonManifolds(), b.XLength, b.YLength, b.ZLength, shp.Volume))
rep.close()
print("DONE")
