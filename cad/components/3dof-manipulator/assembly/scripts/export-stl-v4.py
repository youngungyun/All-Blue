# -*- coding: utf-8 -*-
"""v4 출력용 STL 7개를 components/arm/version 4/ 에 내보낸다 (FreeCADCmd, 이미 있는 파일은 건너뜀).
하우징·뚜껑·어댑터: motor-case/version 4, 링크·스페이서·브래킷·받침대: arm/version 4/arm-mg996r-v4.FCStd.
방향: 하우징 = 앞면이 베드, 뚜껑 = 판이 베드(뒤집음), 어댑터 = 소켓 면이 베드·핀이 위, 링크 = 판이 눕고 보스가 위, 브래킷 = 보스가 위(뒤집음), 스페이서 = 평평, 받침대 = 길이 축을 세움(끝면이 베드)."""
import os

import FreeCAD as App
import Mesh
import MeshPart

V = App.Vector
C = r"C:\geonhee\AllBlue\cad\components"
OUT = os.path.join(C, "arm", "version 4")
mc = App.openDocument(os.path.join(C, "motor-case", "version 4", "motor-case-v4.FCStd"))
ad = App.openDocument(os.path.join(C, "motor-case", "version 4", "shaft-adapter-v4.FCStd"))
arm = App.openDocument(os.path.join(OUT, "arm-mg996r-v4.FCStd"))
for d in (mc, ad, arm):
    d.recompute()
rep = open(os.path.join(OUT, "stl-export-report.txt"), "w", encoding="utf-8")


def orient(s, rot=None, center=False):
    s = s.copy()
    if rot:
        s.rotate(V(0, 0, 0), rot[0], rot[1])
    b = s.BoundBox
    s.translate(V(-(b.XMin + b.XMax) / 2 if center else 0, -(b.YMin + b.YMax) / 2 if center else 0, -b.ZMin))
    return s


ITEMS = [
    ("motor-case-v4-housing.stl", mc.Housing_Body.Shape, None, False, "하우징 (3개)"),
    ("motor-case-v4-lid.stl", mc.Housing_Lid.Shape, (V(1, 0, 0), 180), False, "뚜껑 (3개)"),
    ("shaft-adapter-v4.stl", ad.Adapter.Shape, None, False, "어댑터 (3개)"),
    ("arm-link-std-100.stl", arm.L2_Part.Shape, (V(1, 0, 0), 90), True, "표준 링크 (2개)"),
    ("arm-j1-bracket.stl", arm.B1_Bracket.Shape, (V(1, 0, 0), 180), True, "J1 브래킷 (1개)"),
    ("arm-spacer.stl", arm.Spacer_J2.Shape, (V(1, 0, 0), 90), True, "스페이서 (3개)"),
    ("arm-cradle.stl", arm.L0_Cradle.Shape, (V(0, 1, 0), -90), True, "받침대 (1개, 선택)"),
]
for name, shp, rot, ctr, desc in ITEMS:
    p = os.path.join(OUT, name)
    if os.path.exists(p):
        rep.write("SKIP %s\n" % name); continue
    t = orient(shp, rot, ctr)
    m = MeshPart.meshFromShape(Shape=t, LinearDeflection=0.02, AngularDeflection=0.2)
    m.write(p)
    m2 = Mesh.Mesh(p)
    b = m2.BoundBox
    rep.write("%s | %s | facets %d solid %s manifold %s | %.1f x %.1f x %.1f | vol %.0f mm3\n" % (name, desc, m2.CountFacets, m2.isSolid(), not m2.hasNonManifolds(), b.XLength, b.YLength, b.ZLength, shp.Volume))
rep.close()
print("DONE")
