# -*- coding: utf-8 -*-
"""v8 출력 부품 STL 을 components/arm/version 8/ 에 내보낸다 (FreeCADCmd, 이미 있는 파일은 건너뜀).
굽은 링크 = 첫 구간 + 둘째 구간(+갈고리 뒷벽)을 한 부품으로 합침 (변형 A: bend +60, 변형 B: bend -60).
방향: 링크·크랭크·막대 = 판이 눕는다(+y 가 위), 슬라이더 = 귀 쪽 앞면이 베드, 손가락·링크 판 = 평평, 스페이서·칼라 = 링이 눕는다."""
import os
import traceback

import FreeCAD as App
import Mesh
import MeshPart

V = App.Vector
OUT = r"C:\geonhee\AllBlue\cad\components\arm\version 8"
try:
    arm = App.openDocument(os.path.join(OUT, "arm-mg996r-v8.FCStd"))
    P = arm.getObject("Params")
    rep = open(os.path.join(OUT, "stl-export-report.txt"), "w", encoding="utf-8")


    def chain(o):
        pl = o.Placement
        p = o.getParentGeoFeatureGroup()
        while p is not None:
            pl = p.Placement.multiply(pl)
            p = p.getParentGeoFeatureGroup()
        return pl


    def orient(s, rot=None):
        s = s.copy()
        if rot:
            s.rotate(V(0, 0, 0), rot[0], rot[1])
        b = s.BoundBox
        s.translate(V(-(b.XMin + b.XMax) / 2, -(b.YMin + b.YMax) / 2, -b.ZMin))
        return s


    def write(name, shp, rot, desc, vol=None):
        p = os.path.join(OUT, name)
        if os.path.exists(p):
            rep.write("SKIP %s\n" % name)
            return
        t = orient(shp, rot)
        m = MeshPart.meshFromShape(Shape=t, LinearDeflection=0.02, AngularDeflection=0.2)
        m.write(p)
        m2 = Mesh.Mesh(p)
        b = m2.BoundBox
        rep.write("%s | %s | facets %d solid %s manifold %s | %.1f x %.1f x %.1f | vol %.0f mm3\n" % (name, desc, m2.CountFacets, m2.isSolid(), not m2.hasNonManifolds(), b.XLength, b.YLength, b.ZLength, (vol if vol is not None else shp.Volume)))


    def bent_link(bend):
        P.set("bend_deg", "=%g deg" % bend)
        P.set("j2_deg", "=0 deg")
        arm.recompute()
        inv = chain(arm.getObject("LSeg1_Frame")).inverse().toMatrix()
        parts = []
        for nm in ("L_Seg1", "L_Seg2"):
            o = arm.getObject(nm)
            s = o.Shape.copy()
            s.Placement = chain(o)
            s = s.transformGeometry(inv) if False else s.transformed(inv)
            parts.append(s)
        f = parts[0].fuse(parts[1]).removeSplitter()
        return f


    P.set("j2_deg", "=0 deg")
    P.set("j4_deg", "=0 deg")
    arm.recompute()
    plate = max(arm.Link_1.Shape.Solids, key=lambda x: x.CenterOfMass.z)
    for tag, bend, desc in (("B-60", -60.0, "굽은 링크 (변형 B, bend -60: 막대와 크랭크가 겹치지 않는 쪽)"),):
        f = bent_link(bend)
        valid = f.isValid()
        write("arm-link-bent-%s.stl" % tag, f, (V(1, 0, 0), 90), desc + ": 판이 눕는다, 지지대 필요 (solids %d valid %s)" % (len(f.Solids), valid))
    P.set("bend_deg", "=-60 deg")
    arm.recompute()
    ITEMS = [
        ("arm-j1-bracket.stl", arm.B1_Bracket.Shape, (V(1, 0, 0), 180), "J1 브래킷 (1개): 모터 간격 72 mm, 샤프트 50 mm 기준, 보스가 위(뒤집음), 날개 아래 지지대"),
        ("arm-crank.stl", arm.K3_Part.Shape, (V(1, 0, 0), 90), "아래 크랭크 (1개, 20 mm): 판이 눕고 기둥이 위"),
        ("arm-rod.stl", arm.RD_Part.Shape, (V(1, 0, 0), 90), "평행사변형 막대 (1개, 70 mm): 판이 눕는다"),
        ("arm-grip-crank.stl", arm.J4_Part.Shape, (V(1, 0, 0), 90), "그리퍼 크랭크 (1개): 굽은 곳 핀에서 헐겁게 돈다, 판이 눕고 보스가 위"),
        ("arm-grip-rod.stl", arm.G_Rod.Shape, (V(1, 0, 0), 90), "그리퍼 막대 (1개): 판이 눕는다"),
        ("arm-grip-slider.stl", arm.Slider_Part.Shape, (V(0, 1, 0), 90), "슬라이더 (1개): 앞면(귀 쪽)이 베드, 막대 포크가 위"),
        ("arm-grip-tine.stl", arm.Tine_1.Shape, None, "손가락 (3개): 평평하게 눕는다"),
        ("arm-grip-link-plate.stl", plate, None, "링크 판 (6장): 평평하게 눕는다"),
        ("arm-spacer-4mm.stl", arm.Spacer_J4.Shape, (V(1, 0, 0), 90), "스페이서 4.0 mm 링 Ø17 (J4 용 1개)"),
        ("arm-spacer-12mm.stl", arm.Spacer_J2.Shape, (V(1, 0, 0), 90), "스페이서 12 mm 링 Ø17 (J1, J2, J3 용 3개)"),
        ("arm-collar-J4.stl", arm.Collar_J4.Shape, (V(1, 0, 0), 90), "칼라 Ø17 x 8 (1개): 굽은 곳 샤프트 끝, 슬릿 + M3×12 클램프 볼트 + 너트 홈"),
    ]
    for name, shp, rot, desc in ITEMS:
        write(name, shp, rot, desc)
    rep.close()
    print("DONE")
except BaseException:
    open(os.path.join(OUT, "export-error.txt"), "w", encoding="utf-8").write(traceback.format_exc())
