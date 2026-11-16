# -*- coding: utf-8 -*-
"""
A3 수정 2차 (build-arm-a3fix.py 적용 후 검증에서 발견된 두 결함의 국소 수정). 한 번만 적용 (pad_y_in alias 존재 시 중단).
  (주의: 1번의 패드 안쪽 확장은 검증에서 H1 몸통과 겹쳐 철회했다 — build-arm-a3fix.py 의 "적용 이력" 참고. 이 스크립트의 pad_margin 행은 삭제됨)
  1. L0 탭 패드: 안쪽 가장자리가 너트 포켓·국소 보스를 덮지 못함 (패드 y 13.5~ 에 보스 Ø10.2 가 y 11.4 까지 걸침)
     -> 패드 안쪽 면을 pad_y_in = tab_yc - nut_boss_d/2 로, x 끝을 pad_x1 = -(bolt_xh1 - nut_boss_d/2) 로 (하우징 보스와 겹치지 않게)
  2. 피벗 볼트: 머리가 판 안쪽 면(하우징 윗면과 접촉)에 튀어나오면 J2 에서는 조립 불가 -> 접시머리(90도 카운터싱크)로 판 안쪽 면과 같은 높이로 매립
"""
import importlib.util
import os

import FreeCAD as App

HERE = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts"
spec = importlib.util.spec_from_file_location("a3", os.path.join(HERE, "build-arm-a3.py"))
a3 = importlib.util.module_from_spec(spec); spec.loader.exec_module(a3)
S, R = a3.S, a3.R
ROWS = [
    S("A3 수정 2: L0 패드·접시머리 (ASSUMED)"),
    R("pad_margin", "=0.4 mm", "mm", "ASSUMED", "A3 수정 2", "L0 패드 가장자리가 국소 보스 원에 접하지 않게 하는 여유 (접선이면 불리언 합이 무효가 됨)"),
    R("pad_y_in", "=tab_yc - nut_boss_d / 2 - pad_margin", "mm", "CALC", "A3 수정 2", "L0 탭 패드 안쪽 면 |Y|: 국소 보스 안쪽 + 여유 (하우징 몸통 윗면 위로 걸침)"),
    R("cs_d", "=6.3 mm", "mm", "ASSUMED", "A3 수정 2 (M3 접시머리 Ø6.0 + 여유, 제품 미선정)", "피벗 볼트 접시머리 카운터싱크 지름 (90도)"),
    R("chk_cs_depth", "=link_t - (cs_d / 2 - bolt_r) - wall_min", "mm", "CALC", "", "카운터싱크 아래 남는 판 두께 − 최소 벽"),
    R("chk_pad_housing", "=sqrt(pad_x1 * pad_x1 + pad_y_in * pad_y_in) - hsg_boss_d / 2", "mm", "CALC", "", "L0 패드 안쪽 모서리 ~ 하우징 보스(Ø25) 사이 틈"),
]


def main(save=True):
    doc = App.getDocument("arm_concept") if "arm_concept" in App.listDocuments() else App.openDocument(
        r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\arm-concept.FCStd")
    sh = doc.Params
    if sh.getCellFromAlias("pad_y_in"):
        raise RuntimeError("이미 수정 2가 적용됨. 중단.")
    c = sh.getCellFromAlias("pad_x1")
    sh.set("B" + c[1:], "=-(bolt_xh1 - nut_boss_d / 2 - pad_margin)")
    sh.set("F" + c[1:], "'브래킷 패드 X 끝: 첫 국소 보스 바깥 + 여유 (A3 수정 2 에서 변경)")
    last = max(int(x[1:]) for x in sh.getUsedCells() if x.startswith("A"))
    a3._write_rows(sh, ROWS, last + 1)
    doc.recompute()
    g = doc.getObject
    for n, sg in (("L0_PadP", "+"), ("L0_PadM", "-")):
        o = g(n)
        for prop, expr in list(o.ExpressionEngine):
            if "Params.hsg_out_w / 2" in expr:
                o.setExpression(prop, expr.replace("Params.hsg_out_w / 2", "Params.pad_y_in"))
    # 접시머리: 판 안쪽 면(바깥 +s 의 반대쪽, 하우징 윗면과 접촉하는 면)에 90도 카운터싱크
    #   Part::Cone 은 로컬 +z 로 Radius1 -> Radius2 로 커진다. 로컬 +z 를 월드 -s*y 로 보내 넓은 끝이 안쪽 면 밖으로 나가게 한다.
    #   X 축 회전 s*90도: s=+1 이면 +z -> -y, s=-1 이면 +z -> +y.  좁은 끝(z=0) 은 안쪽 면에서 s*(cs_d/2 - bolt_r) 안으로.
    for tag, parent, pc, s in (("L1", g("J1_Yaw"), "Params.l1_plane_y", "Params.j2_boss_sign"),
                               ("L2", g("J2_Pitch"), "0 mm", "Params.j3_boss_sign")):
        inner_face = "(%s) - (%s) * Params.link_t / 2" % (pc, s)
        for sg in ("P", "M"):
            bo = g("%s_PivBolt%s" % (tag, sg))
            ex = dict(bo.ExpressionEngine)
            cone = doc.addObject("Part::Cone", "%s_CSink%s" % (tag, sg))
            parent.addObject(cone)
            cone.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(1, 0, 0), 90))
            cone.setExpression("Radius1", "Params.bolt_r")
            cone.setExpression("Radius2", "Params.cs_d / 2 + Params.cut_ext")
            cone.setExpression("Height", "Params.cs_d / 2 - Params.bolt_r + Params.cut_ext")
            cone.setExpression(".Placement.Rotation.Angle", "(%s) * 90 deg" % s)
            cone.setExpression(".Placement.Base.x", ex[".Placement.Base.x"])
            cone.setExpression(".Placement.Base.z", ex[".Placement.Base.z"])
            cone.setExpression(".Placement.Base.y", "%s + (%s) * (Params.cs_d / 2 - Params.bolt_r)" % (inner_face, s))
            if App.GuiUp:
                cone.ViewObject.Visibility = False
            hole = g("%s_Part_Holes" % tag)
            hole.Shapes = list(hole.Shapes) + [cone]
    doc.recompute()
    if save:
        doc.save()
    return doc


if __name__ == "__main__":
    main()
