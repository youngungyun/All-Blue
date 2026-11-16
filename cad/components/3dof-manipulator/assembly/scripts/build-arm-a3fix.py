# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — PRD-12 A3 수정 (설계 검토 승인 사항 반영)  (FreeCAD 1.1)

arm-concept.FCStd 에 한 번만 적용한다 (nut_boss_t alias 가 있으면 중단). 하우징 원본·관절 중심·FK 구조는 건드리지 않는다.

변경 내용
  1. l1_head_below 19 -> 7 mm : L1 수직 판 아래 모서리를 올려 L3 머리와의 간섭(A-3)을 없앤다. 보스 구멍은 아래로 열린 홈이 된다.
  2. 임시 탭(IF-01) 위치 lug_x0 -1.4 -> 9, lug_len 20 -> 21 (이 스크립트는 8/22 로 적용했고 3차 보정에서 9/21 로 바꿈; 아래 "적용 이력") : L2 머리의 탭 볼트 구멍과 J3 피벗 볼트 구멍이 겹치던 문제(A-1) 해소.
     bolt_inset 5 -> fs_edge_min(5.1, 체결 규격에서 도출).  하우징 원본이 아니라 arm-concept 의 임시 인터페이스 값만 바꾼다.
  3. 4 mm 링크 판의 탭 체결: 판 바깥면(탭 반대쪽)에 국소 보스(지름 nut_boss_d, 높이 nut_boss_extra) + 육각 캡티브 너트 포켓.
     적용: L1, L2, L3 의 탭 볼트 구멍 (판당 4개). L0 패드는 국소 보스 대신 패드 전체 두께를 nut_boss_t 로 (적용 이력 참고).
  4. J2/J3 피벗 브릿지 기둥: 볼트 2개 간격 5 mm 에서는 너트 포켓이 서로·기둥 폭과 겹치므로 열 삽입 너트(ASSUMED) 구멍으로 한다.
     피벗 볼트 간격·기둥 폭(piv_w)은 삽입 구멍 지름·최소 벽에서 도출.

적용 이력 (이 스크립트 적용 후 같은 파일에서 수행한 수정 — 검증에서 발견된 결함 보정. 최종 값은 Params 시트가 정본)
  - build-arm-a3fix2.py : L0 패드 안쪽 확장 + 피벗 볼트 접시머리(카운터싱크). 이후 L0 패드 안쪽 확장은 철회 (아래)
  - L0 패드: H1 몸통 옆면과 겹침(504 mm3) 발견 -> pad_x1·pad_y_in 을 원래 식으로 되돌리고, 국소 보스 원(L0_NBoss*) 4개를 지우고
    L0_PadP/M 의 아래면을 nut_boss_extra 만큼 내려 패드 두께를 5 mm 로 함 (J1 은 패드 높이에 하우징 몸통이 있어 보스 원이 몸통에 걸림)
  - 접시머리 간격: piv_bolt_dx = (cs_d + wall_min)/2 = 3.95 (피벗 볼트 간격 7.9), piv_w = 15.3 (도출). 이에 맞춰 lug_x0 9, lug_len 21
  - l2/l3_head_x0 = len - bolt_xh2 - nut_boss_d/2 - wall_min (탭 끝 + link_edge 에서 변경: 머리 뒤 가장자리가 J1 기둥에 틈 0 으로 닿는 것 방지)
"""
import importlib.util
import os

import FreeCAD as App

HERE = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts"
spec = importlib.util.spec_from_file_location("a3", os.path.join(HERE, "build-arm-a3.py"))
a3 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(a3)

S, R = a3.S, a3.R

ROWS = [
    S("A3 수정: 체결 규격 참조 (arm_std)"),
    R("fs_nut_pocket_af", "=arm_std#Fastener.fs_nut_pocket_af", "mm", "CALC", "arm_std", "너트 포켓 대변 거리"),
    R("fs_nut_pocket_t", "=arm_std#Fastener.fs_nut_pocket_t", "mm", "CALC", "arm_std", "너트 포켓 깊이"),
    R("fs_nut_corner_d", "=arm_std#Fastener.fs_nut_corner_d", "mm", "CALC", "arm_std", "너트 포켓 모서리 지름"),
    R("fs_edge_min", "=arm_std#Fastener.fs_edge_min", "mm", "CALC", "arm_std", "구멍 중심 ~ 가장자리 최소"),
    R("fs_boss_min_d", "=arm_std#Fastener.fs_boss_min_d", "mm", "CALC", "arm_std", "국소 보스 최소 지름"),
    S("A3 수정: 국소 보스 + 캡티브 너트 / 열 삽입 너트 (ASSUMED)"),
    R("wall_min", "=1.6 mm", "mm", "ASSUMED", "arm_std prt_wall_min 과 같은 값", "구멍·포켓 사이 최소 벽"),
    R("nut_floor_t", "=2.4 mm", "mm", "ASSUMED", "A3 수정", "너트 포켓 바닥(포켓~반대면) 두께: 벽 1.5배"),
    R("nut_boss_t", "=max(link_t; fs_nut_pocket_t + nut_floor_t)", "mm", "CALC", "A3 수정", "포켓이 있는 곳의 판 두께 (4 mm 판은 국소 보강)"),
    R("nut_boss_extra", "=nut_boss_t - link_t", "mm", "CALC", "A3 수정", "판 바깥면 위로 올라오는 국소 보스 높이"),
    R("nut_boss_d", "=fs_boss_min_d", "mm", "CALC", "A3 수정", "국소 보스 지름"),
    R("ins_d", "=4.2 mm", "mm", "ASSUMED", "A3 수정 (M3 열 삽입 너트 구멍, 제품 미선정)", "피벗 기둥 삽입 너트 구멍 지름"),
    R("ins_depth", "=5.5 mm", "mm", "ASSUMED", "A3 수정", "피벗 기둥 삽입 너트 구멍 깊이"),
    R("piv_bolt_dx", "=(ins_d + wall_min) / 2", "mm", "CALC", "A3 수정", "피벗 볼트 2개의 기둥 중심 기준 간격(±)"),
    S("A3 수정 검사 — 음수면 위반"),
    R("chk_l1_pocket_edge", "=l1_head_below + bolt_xh1 - nut_boss_d / 2 - wall_min", "mm", "CALC", "",
      "L1 아래 가장자리 ~ 첫 번째 국소 보스 사이 여유"),
    R("chk_nut_wall_boss", "=sqrt(bolt_xh1 * bolt_xh1 + tab_yc * tab_yc) - boss_hole_r - fs_nut_corner_d / 2 - wall_min", "mm", "CALC", "",
      "너트 포켓 모서리 ~ 보스 구멍 사이 벽 − 최소 벽"),
    R("chk_nut_pair", "=(bolt_xh2 - bolt_xh1) - fs_nut_corner_d - wall_min", "mm", "CALC", "", "같은 판의 인접 너트 포켓 사이 벽 − 최소 벽"),
    R("chk_nut_boss_pair", "=(bolt_xh2 - bolt_xh1) - nut_boss_d", "mm", "CALC", "", "인접 국소 보스가 서로 겹치지 않는가"),
    R("chk_tab_pivbolt", "=sqrt((bolt_xh1 - piv_bolt_dx) ^ 2 + (j3_piv_z - tab_yc) ^ 2) - 2 * bolt_r - wall_min", "mm", "CALC", "",
      "L2 탭 볼트 구멍 ~ J3 피벗 볼트 구멍 사이 벽 − 최소 벽 (겹침 해소 확인)"),
    R("chk_post_boss_x", "=bolt_xh1 - nut_boss_d / 2 - piv_w / 2 - layer_min_gap", "mm", "CALC", "",
      "L2 첫 국소 보스 ~ J3 피벗 기둥 사이 틈 − 최소 틈 (같은 면에 놓임)"),
    R("chk_boss_layer_gap", "=layer_delta_j2 - link_t - nut_boss_extra - layer_min_gap", "mm", "CALC", "",
      "국소 보스 윗면 ~ 반대 층 판 사이 틈 − 최소 틈"),
    R("chk_ins_wall_z", "=piv_h / 2 - ins_d / 2 - wall_min", "mm", "CALC", "", "피벗 기둥 높이 방향 삽입 구멍 벽 − 최소 벽"),
    R("chk_tab_outer_wall", "=lug_prot / 2 - fs_hole_d / 2 - wall_min", "mm", "CALC", "",
      "임시 탭 바깥쪽 가장자리 벽 − 최소 벽 (음수 = 알려진 위반: 하우징 탭은 PRD-04 S4 에서 설계, 이 값은 확정 아님)"),
]


def ex_cell(sh, alias):
    c = sh.getCellFromAlias(alias)
    return c


def set_row(sh, alias, expr, status=None, src=None, desc=None, new_alias=None):
    c = sh.getCellFromAlias(alias)
    row = c[1:]
    sh.set("B" + row, expr)
    if status:
        sh.set("D" + row, "'" + status)
        for col in "D":
            pass
        sh.setBackground("D" + row, a3.STATUS_COLOR[status])
        sh.setBackground("B" + row, a3.STATUS_COLOR[status])
    if src is not None:
        sh.set("E" + row, "'" + src)
    if desc is not None:
        sh.set("F" + row, "'" + desc)
    if new_alias:
        sh.setAlias(c, "")
        sh.set("A" + row, "'" + new_alias)
        sh.setAlias(c, new_alias)


class FixBuilder(a3.Builder):
    def prism_y(self, parent, name, cx, cz, y):
        o = self.doc.addObject("Part::Prism", name)
        parent.addObject(o)
        o.Polygon = 6
        o.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(1, 0, 0), -90))
        o.setExpression("Circumradius", self.ex("fs_nut_corner_d / 2"))
        o.setExpression("Height", self.ex("abs((%s) - (%s))" % (y[1], y[0])))
        o.setExpression(".Placement.Base.x", self.ex(cx))
        o.setExpression(".Placement.Base.y", self.ex("min(%s; %s)" % y))
        o.setExpression(".Placement.Base.z", self.ex(cz))
        self._hide(o)
        return o

    def prism_z(self, parent, name, cx, cy, z):
        o = self.doc.addObject("Part::Prism", name)
        parent.addObject(o)
        o.Polygon = 6
        o.setExpression("Circumradius", self.ex("fs_nut_corner_d / 2"))
        o.setExpression("Height", self.ex("abs((%s) - (%s))" % (z[1], z[0])))
        o.setExpression(".Placement.Base.x", self.ex(cx))
        o.setExpression(".Placement.Base.y", self.ex(cy))
        o.setExpression(".Placement.Base.z", self.ex("min(%s; %s)" % z))
        self._hide(o)
        return o


def add_shapes(obj, new):
    obj.Shapes = list(obj.Shapes) + list(new)


def nut_y(B, parent, tag, yc, o, pts, add_obj, hole_obj):
    """y 축이 판 두께인 링크: pts = [(이름, cx, cz)]"""
    y_face = "(%s) + (%s) * link_t / 2" % (yc, o)
    y_end = "(%s) + (%s) * (link_t / 2 + nut_boss_extra)" % (yc, o)
    yA = "(%s) + (%s) * cut_ext" % (y_end, o)
    yB = "(%s) - (%s) * fs_nut_pocket_t" % (y_end, o)
    bosses, pockets = [], []
    for nm, cx, cz in pts:
        bosses.append(B.cyl_y(parent, "%s_NBoss%s" % (tag, nm), cx, cz, "nut_boss_d / 2", (y_face, y_end)))
        pockets.append(B.prism_y(parent, "%s_Nut%s" % (tag, nm), cx, cz, (yA, yB)))
    add_shapes(add_obj, bosses)
    add_shapes(hole_obj, pockets)


def main(save=True):
    doc = App.getDocument("arm_concept") if "arm_concept" in App.listDocuments() else App.openDocument(
        r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\arm-concept.FCStd")
    sh = doc.Params
    if sh.getCellFromAlias("nut_boss_t"):
        raise RuntimeError("이미 A3 수정이 적용된 파일입니다 (nut_boss_t alias 존재). 중단합니다.")

    # 1) 파라미터 변경 (기존 행)
    set_row(sh, "l1_head_below", "=7 mm", "ASSUMED", "A3 수정 (승인: 19 -> 7)",
            "L1 수직 판이 J2 축 아래로 내려오는 길이: L3 머리와의 간섭(A-3) 해소용. 보스 구멍이 아래로 열린 홈이 됨")
    set_row(sh, "lug_x0", "=8 mm", "ASSUMED", "A3 수정 (임시 탭 위치, 하우징 탭 PRD-04 S4 미설계)",
            "임시 탭 시작 x_h: 탭 볼트와 J3 피벗 볼트 구멍 겹침 해소를 위해 뒤쪽(+x_h)으로 이동")
    set_row(sh, "lug_len", "=22 mm", "ASSUMED", "A3 수정 (임시 탭)", "임시 탭 길이 (x_h 8 ~ 30, 하우징 끝 31.4 이내)")
    set_row(sh, "bolt_inset", "=fs_edge_min", "CALC", "A3 수정", "탭 볼트 위치: 탭 끝에서 안쪽 거리 = 체결 규격 가장자리 최소")
    set_row(sh, "piv_w", "=2 * (piv_bolt_dx + ins_d / 2 + wall_min)", "CALC", "A3 수정",
            "피벗 브릿지 기둥·판 폭: 열 삽입 너트 구멍 2개 + 최소 벽에서 도출")
    set_row(sh, "chk_l1_hole_edge", "=l1_head_below", "CALC", "", "", new_alias="chk_l1_notch_depth")
    set_row(sh, "chk_l1_notch_depth", "=l1_head_below", "CALC", "A3 수정",
            "(정보) L1 판이 J2 축 아래로 내려오는 길이. 보스 구멍 반지름보다 작으면 홈이 열림(의도됨, 이전 chk_l1_hole_edge 대체)")
    sh.set("F" + sh.getCellFromAlias("chk_l1_notch_depth")[1:], "'(정보) 7 < 보스 구멍 반지름: 홈이 열림(의도). 이전 chk_l1_hole_edge 는 대체됨")

    last = max(int(c[1:]) for c in sh.getUsedCells() if c.startswith("A"))
    a3._write_rows(sh, ROWS, last + 1)
    doc.recompute()

    # 2) 형상 추가
    B = FixBuilder(doc)
    arm, j1, j2, j3 = (doc.getObject(n) for n in ("Arm_Assembly", "J1_Yaw", "J2_Pitch", "J3_Pitch"))
    g = doc.getObject

    # L0 탭 패드: 바깥면 = 아래면 (z 아래로 돌출)
    zf, ze = "pad_bot_z", "pad_bot_z - nut_boss_extra"
    pts = [("%s%s" % (i, s), "-" + xh, y) for i, xh in (("1", "bolt_xh1"), ("2", "bolt_xh2")) for s, y in (("P", "tab_yc"), ("M", "-tab_yc"))]
    bos, pk = [], []
    for nm, cx, cy in pts:
        bos.append(B.cyl_z(arm, "L0_NBoss" + nm, cx, cy, "nut_boss_d / 2", (zf, ze)))
        pk.append(B.prism_z(arm, "L0_Nut" + nm, cx, cy, ("(%s) - cut_ext" % ze, "(%s) + fs_nut_pocket_t" % ze)))
    add_shapes(g("L0_Additive"), bos)
    add_shapes(g("L0_BaseBracket_Holes"), pk)

    # L1: 판 중심면 y = l1_plane_y, 바깥 = j2_boss_sign
    pts = [("%s%s" % (i, s), "j2_off_x " + sg + " tab_yc", "-l1_drop + " + xh)
           for i, xh in (("1", "bolt_xh1"), ("2", "bolt_xh2")) for s, sg in (("P", "+"), ("M", "-"))]
    nut_y(B, j1, "L1", "l1_plane_y", "j2_boss_sign", pts, g("L1_Additive"), g("L1_Part_Holes"))
    # L2: 판 중심면 y = 0, 바깥 = j3_boss_sign (J3 고정 판)
    pts = [("%s%s" % (i, s), "l2_len - " + xh, z) for i, xh in (("1", "bolt_xh1"), ("2", "bolt_xh2")) for s, z in (("P", "tab_yc"), ("M", "-tab_yc"))]
    nut_y(B, j2, "L2", "0 mm", "j3_boss_sign", pts, g("L2_Additive"), g("L2_Part_Holes"))
    # L3: 바깥 = j4_boss_sign (J4 고정 판)
    pts = [("%s%s" % (i, s), "l3_len - " + xh, z) for i, xh in (("1", "bolt_xh1"), ("2", "bolt_xh2")) for s, z in (("P", "tab_yc"), ("M", "-tab_yc"))]
    nut_y(B, j3, "L3", "0 mm", "j4_boss_sign", pts, g("L3_Additive"), g("L3_Part_Holes"))

    # 3) 피벗 볼트 위치: piv_w / 4 -> piv_bolt_dx, 피벗 기둥에 열 삽입 너트 구멍 추가
    for o in doc.Objects:
        for prop, expr in list(o.ExpressionEngine):
            if "Params.piv_w / 4" in expr:
                o.setExpression(prop, expr.replace("Params.piv_w / 4", "Params.piv_bolt_dx"))
    for tag, parent, ax_x, post_z, face_y, s in (
            ("J2", j1, "j2_off_x", "-l1_drop + j2_piv_z", "l1_plane_y + j2_boss_sign * link_t / 2", "j2_boss_sign"),
            ("J3", j2, "l2_len", "j3_piv_z", "j3_boss_sign * link_t / 2", "j3_boss_sign")):
        ins = []
        for sg, nm in (("+", "P"), ("-", "M")):
            ins.append(B.cyl_y(parent, "%s_Ins%s" % (tag, nm), "(%s) %s piv_bolt_dx" % (ax_x, sg), post_z, "ins_d / 2",
                               ("(%s) - (%s) * cut_ext" % (face_y, s), "(%s) + (%s) * ins_depth" % (face_y, s))))
        cut = g(tag + "_PivotBridge")
        hole = cut.Tool
        f = doc.addObject("Part::MultiFuse", tag + "_PivotBridge_Holes")
        parent.addObject(f)
        f.Shapes = [hole] + ins
        B._hide(f)
        cut.Tool = f
    doc.recompute()
    if save:
        doc.save()
    return doc


if __name__ == "__main__":
    main()
