# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — PRD-12 A3: 링크 L1·L2·L3, 본체 브래킷, 수동 피벗 브릿지 (FreeCAD 1.1)

arm-concept.FCStd (A1 골격 + A2 하우징) 위에 추가한다. 하우징 원본은 수정하지 않는다.
모든 형상은 Part 기본 도형(Box/Cylinder) + MultiFuse/Cut 이며, 치수·위치는 전부 Params alias 표현식이다.

만드는 부품 (모두 '개념 형상': 제작 가능성 검토용, 상세 체결부 아님)
  L0_BaseBracket  본체 브래킷 (J1 고정부): 베이스 판 + 다리 2개 + 탭 패드 + J1 수동 피벗 팔
  L1_Link         J1 구동 링크: 회전 원판 + 허브 보스 + J2 고정 판(수직 판) + 가장자리 리브
  J2_PivotBridge  J2 수동 피벗 브릿지 (L1 에 체결): 기둥 + 피벗 판 + 부싱 보스
  L2_Link         J2 구동 링크 = J3 고정 링크: 회전 패드 + 허브 보스 + 막대 + 머리(H3 체결) + 리브
  J3_PivotBridge  J3 수동 피벗 브릿지 (L2 머리에 체결)
  L3_Link         J3 구동 링크 = J4 고정 링크: L2 와 같은 구조 (머리가 H4 를 잡음)
임시 형상: 마운팅 탭(IF01), 허브·커플러 자리(IF02) 는 A2 의 [자리표시] 그대로 — 링크의 볼트 구멍이 그 자리에 맞춰져 있다.

원칙: 이미 A3가 적용된 파일(link_w alias 존재)이면 중단. 그리퍼(J4 구동부)는 만들지 않는다 (A4).
"""
import os
import re

import FreeCAD as App

try:
    _SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _SCRIPT_DIR = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts"
DOC_NAME = "arm_concept"

STATUS_COLOR = {
    "GIVEN": (0.80, 0.88, 1.00), "MEASURED": (0.80, 1.00, 0.80), "CALC": (0.88, 0.88, 0.88),
    "ASSUMED": (1.00, 0.95, 0.65), "TBD": (1.00, 0.78, 0.78), "POSE": (0.85, 0.80, 1.00),
}
SECTION_COLOR = (0.30, 0.35, 0.45)


def S(t):
    return ("#", t)


def R(alias, expr, unit, status, src, desc):
    return (alias, expr, unit, status, src, desc)


ROWS = [
    S("A3 외부 참조"),
    R("hsg_boss_d", "=housing_mg90s#Params.hsg_boss_d", "mm", "CALC", "housing_mg90s", "하우징 보스 지름"),
    R("fs_hole_d", "=arm_std#Fastener.fs_hole_d", "mm", "CALC", "arm_std", "체결 규격에서 도출된 관통 구멍 (M3 → M4 변경 시 따라감)"),
    R("shaft_d", "=arm_std#Parts.shaft_d", "mm", "CALC", "arm_std", "출력축 지름 Ø6"),
    S("A3 링크 판 공통 — 개념 형상 (전부 ASSUMED)"),
    R("link_w", "=16 mm", "mm", "ASSUMED", "1차 개념 모델 link_w", "L2·L3 막대 폭"),
    R("link_end_r", "=12 mm", "mm", "ASSUMED", "A3", "회전 끝(허브 쪽) 둥근 패드 반지름"),
    R("link_edge", "=5 mm", "mm", "ASSUMED", "A3 (M3 가장자리 거리 5.1 근사)", "구멍·홈 주변 최소 가장자리"),
    R("hub_boss_h", "=6 mm", "mm", "ASSUMED", "A3", "구동 판 바깥쪽 허브 보스(국소 보강) 높이: 축 클램프 길이 확보"),
    R("boss_hole_clr", "=1 mm", "mm", "ASSUMED", "A3", "하우징 보스가 지나는 구멍의 반지름 여유"),
    R("shaft_hole_clr", "=0.1 mm", "mm", "ASSUMED", "A3", "축 구멍 지름 여유 (클램프·세트 스크루 상세는 PRD-05)"),
    R("cut_ext", "=1 mm", "mm", "ASSUMED", "수치 보호", "관통 구멍 절단 도구를 판 양쪽으로 늘리는 길이"),
    R("bolt_inset", "=5 mm", "mm", "ASSUMED", "A3", "탭 볼트 위치: 탭 끝에서 안쪽 거리"),
    R("rib_t", "=1.6 mm", "mm", "ASSUMED", "arm_std prt_wall_min", "리브 두께 (둘레 4줄)"),
    R("rib_h", "=4 mm", "mm", "ASSUMED", "A3", "리브 높이 (판 면에서)"),
    R("rib_x0", "=22 mm", "mm", "ASSUMED", "A3", "L2·L3 리브 시작 위치 (허브 쪽 끝에서)"),
    R("rib_gap", "=1 mm", "mm", "ASSUMED", "A3", "리브 끝 ~ 다음 하우징 몸통 시작 사이 틈"),
    S("A3 수동 피벗 · J1 지지 — 개념 형상 (ASSUMED)"),
    R("piv_gap", "=1 mm", "mm", "ASSUMED", "A3", "허브 보스 끝 ~ 피벗 판 틈"),
    R("piv_w", "=10 mm", "mm", "ASSUMED", "A3", "피벗 브릿지 기둥·판 폭 (x 방향)"),
    R("piv_h", "=8 mm", "mm", "ASSUMED", "A3 (j2 기둥이 보스와 J1 피벗 팔 사이 틈에 들어가도록 폭과 분리)", "피벗 브릿지 기둥 높이 (z 방향)"),
    R("piv_boss_r", "=7 mm", "mm", "ASSUMED", "A3", "피벗 부싱 보스 반지름"),
    R("piv_hole_clr", "=0.5 mm", "mm", "ASSUMED", "A3", "피벗 구멍 지름 여유 (부싱·베어링 상세는 PRD-05)"),
    R("j2_piv_z", "=18 mm", "mm", "ASSUMED", "A3", "J2 피벗 기둥 중심 높이 (J2 축 위, L2가 지나지 않는 위쪽). 아래는 하우징 보스, 위는 J1 피벗 팔이 한계"),
    R("j3_piv_z", "=19 mm", "mm", "ASSUMED", "A3", "J3 피벗 기둥 중심 높이 (J3 축 위, L3가 지나지 않는 위쪽)"),
    R("j1_disc_r", "=28 mm", "mm", "ASSUMED", "A3", "J1 구동 원판 반지름 (수직 판 윗 모서리를 덮음)"),
    R("j1_arm_w", "=12 mm", "mm", "ASSUMED", "A3", "J1 피벗 팔·기둥 폭 (원판·L1이 지나지 않는 +y 부채꼴 안)"),
    R("post_y0", "=31 mm", "mm", "ASSUMED", "A3", "J1 피벗 기둥 안쪽 면 Y (원판 반지름 + 여유)"),
    R("bp_x", "=70 mm", "mm", "ASSUMED", "A3", "본체 브래킷 베이스 판 X 길이"),
    R("bp_margin", "=3 mm", "mm", "ASSUMED", "A3", "베이스 판이 J1 피벗 기둥 바깥으로 더 나온 길이"),
    R("l1_head_below", "=19 mm", "mm", "ASSUMED", "A3", "L1 수직 판이 J2 축 아래로 내려오는 길이 (보스 구멍 + 가장자리)"),
    S("A3 도출 (CALC)"),
    R("l1_plane_y", "=h2_y + j2_boss_sign * stator_c_j2", "mm", "CALC", "층 식", "L1 수직 판 중심면 Y (J1 프레임)"),
    R("head_hz", "=hsg_out_w / 2 + lug_prot + link_edge", "mm", "CALC", "층 식", "고정 판 머리의 반폭 (탭 바깥 + 가장자리)"),
    R("l1_hx", "=head_hz", "mm", "CALC", "층 식", "L1 수직 판 반폭"),
    R("boss_hole_r", "=hsg_boss_d / 2 + boss_hole_clr", "mm", "CALC", "층 식", "하우징 보스 통과 구멍 반지름"),
    R("shaft_hole_r", "=(shaft_d + shaft_hole_clr) / 2", "mm", "CALC", "층 식", "축 구멍 반지름"),
    R("piv_hole_r", "=(shaft_d + piv_hole_clr) / 2", "mm", "CALC", "층 식", "피벗 구멍 반지름"),
    R("bolt_r", "=fs_hole_d / 2", "mm", "CALC", "층 식", "체결 구멍 반지름"),
    R("tab_yc", "=hsg_out_w / 2 + lug_prot / 2", "mm", "CALC", "층 식", "탭 중심의 y_h 위치 (±)"),
    R("bolt_xh1", "=lug_x0 + bolt_inset", "mm", "CALC", "층 식", "탭 볼트 1의 x_h"),
    R("bolt_xh2", "=lug_x0 + lug_len - bolt_inset", "mm", "CALC", "층 식", "탭 볼트 2의 x_h"),
    R("leg_y0", "=hsg_out_w / 2 + lug_prot", "mm", "CALC", "층 식", "브래킷 다리 안쪽 면 |Y| (탭 바깥 끝)"),
    R("bp_y", "=2 * (post_y0 + link_t + bp_margin)", "mm", "CALC", "층 식", "베이스 판 Y 폭"),
    R("disc_top_z", "=h1_z0 - (rotor_c - link_t / 2)", "mm", "CALC", "층 식", "L1 원판 윗면 Z (J1 프레임)"),
    R("disc_bot_z", "=h1_z0 - (rotor_c + link_t / 2)", "mm", "CALC", "층 식", "L1 원판 아랫면 Z"),
    R("hub1_bot_z", "=disc_bot_z - hub_boss_h", "mm", "CALC", "층 식", "L1 허브 보스 아랫면 Z"),
    R("piv1_top_z", "=hub1_bot_z - piv_gap", "mm", "CALC", "층 식", "J1 피벗 판 윗면 Z"),
    R("piv1_bot_z", "=piv1_top_z - link_t", "mm", "CALC", "층 식", "J1 피벗 판 아랫면 Z"),
    R("pad_top_z", "=h1_z0 - stator_c_j1 + link_t / 2", "mm", "CALC", "층 식", "브래킷 탭 패드 윗면 Z"),
    R("pad_bot_z", "=h1_z0 - stator_c_j1 - link_t / 2", "mm", "CALC", "층 식", "브래킷 탭 패드 아랫면 Z"),
    R("pad_x0", "=-(lug_x0 + lug_len + link_edge)", "mm", "CALC", "층 식", "브래킷 패드 X 시작 (x_h1 = −X)"),
    R("pad_x1", "=-lug_x0 + link_edge", "mm", "CALC", "층 식", "브래킷 패드 X 끝"),
    R("l2_head_x0", "=min(l2_len - lug_x0 - lug_len - link_edge; l2_len - boss_hole_r - link_edge)", "mm", "CALC", "층 식", "L2 머리 X 시작"),
    R("l2_head_x1", "=l2_len + boss_hole_r + link_edge", "mm", "CALC", "층 식", "L2 머리 X 끝"),
    R("l3_head_x0", "=min(l3_len - lug_x0 - lug_len - link_edge; l3_len - boss_hole_r - link_edge)", "mm", "CALC", "층 식", "L3 머리 X 시작"),
    R("l3_head_x1", "=l3_len + boss_hole_r + link_edge", "mm", "CALC", "층 식", "L3 머리 X 끝"),
    R("rib_x1_l2", "=l2_len - hsg_out_x1 - rib_gap", "mm", "CALC", "층 식", "L2 리브 끝 X"),
    R("rib_x1_l3", "=l3_len - hsg_out_x1 - rib_gap", "mm", "CALC", "층 식", "L3 리브 끝 X"),
    R("l1_plate_z0", "=-l1_drop - l1_head_below", "mm", "CALC", "층 식", "L1 수직 판 아랫면 Z"),
    R("l1_plate_z1", "=disc_bot_z + link_t / 2", "mm", "CALC", "층 식", "L1 수직 판 윗면 Z (원판 안으로 겹침)"),
    S("A3 검사 — 음수면 위반"),
    R("chk_rib_len_l2", "=rib_x1_l2 - rib_x0", "mm", "CALC", "", "L2 리브 길이가 양수인가"),
    R("chk_rib_len_l3", "=rib_x1_l3 - rib_x0", "mm", "CALC", "", "L3 리브 길이가 양수인가"),
    R("chk_disc_cover", "=j1_disc_r - sqrt(l1_hx * l1_hx + (abs(l1_plane_y) + link_t / 2) * (abs(l1_plane_y) + link_t / 2))",
      "mm", "CALC", "", "원판이 L1 수직 판의 윗 모서리를 덮는가"),
    R("chk_post_clear", "=post_y0 - j1_disc_r", "mm", "CALC", "", "J1 피벗 기둥과 원판 사이 틈"),
    R("chk_j2_piv_boss", "=j2_piv_z - piv_h / 2 - hsg_boss_d / 2", "mm", "CALC", "",
      "J2 피벗 기둥 아랫변(축에서 가장 가까운 점)과 하우징 보스 사이 틈 (음수 = 겹침)"),
    R("chk_j3_piv_boss", "=j3_piv_z - piv_h / 2 - hsg_boss_d / 2", "mm", "CALC", "",
      "J3 피벗 기둥 아랫변과 하우징 보스 사이 틈"),
    R("chk_j2_piv_j1arm", "=piv1_bot_z - (-l1_drop + j2_piv_z + piv_h / 2) - piv_gap", "mm", "CALC", "",
      "J2 피벗 기둥 윗변과 J1 피벗 팔 아랫면 사이 틈 − 최소 틈 (J1 팔은 고정, 기둥은 J1과 함께 회전)"),
    R("chk_l1_hole_edge", "=l1_head_below - boss_hole_r - link_edge", "mm", "CALC", "", "L1 보스 구멍 아래 가장자리 여유"),
]


def _write_rows(sheet, rows, start_row):
    r = start_row
    for row in rows:
        if row[0] == "#":
            sheet.set("A{}".format(r), "'--- {} ---".format(row[1]))
            sheet.setStyle("A{}".format(r), "bold")
            for col in "ABCDEF":
                sheet.setBackground("{}{}".format(col, r), SECTION_COLOR)
                sheet.setForeground("{}{}".format(col, r), (1.0, 1.0, 1.0))
        else:
            name, value, unit, status, src, desc = row
            sheet.set("A{}".format(r), "'" + name)
            sheet.set("B{}".format(r), value)
            sheet.setAlias("B{}".format(r), name)
            sheet.set("C{}".format(r), "'" + unit)
            sheet.set("D{}".format(r), "'" + status)
            sheet.set("E{}".format(r), "'" + src)
            sheet.set("F{}".format(r), "'" + desc)
            for col in "BD":
                sheet.setBackground("{}{}".format(col, r), STATUS_COLOR[status])
        r += 1


def extend_params(doc):
    sh = doc.Params
    if sh.getCellFromAlias("link_w"):
        raise RuntimeError("이미 A3가 적용된 파일입니다 (link_w alias 존재). 중단합니다.")
    last = max(int(c[1:]) for c in sh.getUsedCells() if c.startswith("A"))
    _write_rows(sh, ROWS, last + 1)
    doc.recompute()


# ---------------------------------------------------------------------------
# 도형 도우미 — 표현식 문자열의 alias 는 자동으로 'Params.' 를 붙인다. 0 은 '0 mm' 로 쓴다.
# ---------------------------------------------------------------------------
class Builder:
    def __init__(self, doc):
        self.doc = doc
        self.aliases = {doc.Params.getAlias(c) for c in doc.Params.getUsedCells() if doc.Params.getAlias(c)}

    def ex(self, s):
        return re.sub(r"\b[A-Za-z_][A-Za-z0-9_]*\b", lambda m: "Params." + m.group(0) if m.group(0) in self.aliases else m.group(0), s)

    def _hide(self, o):
        if App.GuiUp:
            o.ViewObject.Visibility = False

    def box(self, parent, name, x, y, z):
        o = self.doc.addObject("Part::Box", name)
        parent.addObject(o)
        for prop, (a, b) in zip(("Length", "Width", "Height"), (x, y, z)):
            o.setExpression(prop, self.ex("abs((%s) - (%s))" % (b, a)))
        for comp, (a, b) in zip("xyz", (x, y, z)):
            o.setExpression(".Placement.Base." + comp, self.ex("min(%s; %s)" % (a, b)))
        self._hide(o)
        return o

    def cyl_y(self, parent, name, cx, cz, r, y):
        """Y 축 원통: 중심 (cx, cz), 반지름 r, y = (시작, 끝)."""
        o = self.doc.addObject("Part::Cylinder", name)
        parent.addObject(o)
        o.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(1, 0, 0), -90))
        o.setExpression("Radius", self.ex(r))
        o.setExpression("Height", self.ex("abs((%s) - (%s))" % (y[1], y[0])))
        o.setExpression(".Placement.Base.x", self.ex(cx))
        o.setExpression(".Placement.Base.y", self.ex("min(%s; %s)" % y))
        o.setExpression(".Placement.Base.z", self.ex(cz))
        self._hide(o)
        return o

    def cyl_z(self, parent, name, cx, cy, r, z):
        o = self.doc.addObject("Part::Cylinder", name)
        parent.addObject(o)
        o.setExpression("Radius", self.ex(r))
        o.setExpression("Height", self.ex("abs((%s) - (%s))" % (z[1], z[0])))
        o.setExpression(".Placement.Base.x", self.ex(cx))
        o.setExpression(".Placement.Base.y", self.ex(cy))
        o.setExpression(".Placement.Base.z", self.ex("min(%s; %s)" % z))
        self._hide(o)
        return o

    def fuse(self, parent, name, objs):
        f = self.doc.addObject("Part::MultiFuse", name)
        parent.addObject(f)
        f.Shapes = objs
        self._hide(f)
        return f

    def cut(self, parent, name, label, base, tools, color):
        t = tools[0] if len(tools) == 1 else self.fuse(parent, name + "_Holes", tools)  # MultiFuse 는 도형 2개 이상 필요
        c = self.doc.addObject("Part::Cut", name)
        parent.addObject(c)
        c.Label = label
        c.Base, c.Tool = base, t
        if App.GuiUp:
            c.ViewObject.ShapeColor = color
        return c


Z0 = "0 mm"
BASE_C, L1_C, L2_C, L3_C, PIV_C = (0.60, 0.50, 0.40), (0.95, 0.78, 0.20), (0.35, 0.65, 0.95), (0.45, 0.85, 0.45), (0.70, 0.45, 0.85)


def build_base(B, arm):
    ext = "cut_ext"
    add = [
        B.box(arm, "L0_BasePlate", ("-bp_x / 2", "bp_x / 2"), ("-bp_y / 2", "bp_y / 2"), ("-base_t", Z0)),
        B.box(arm, "L0_LegP", ("pad_x0", "pad_x1"), ("leg_y0", "leg_y0 + link_t"), ("pad_bot_z", "-base_t")),
        B.box(arm, "L0_LegM", ("pad_x0", "pad_x1"), ("-leg_y0 - link_t", "-leg_y0"), ("pad_bot_z", "-base_t")),
        B.box(arm, "L0_PadP", ("pad_x0", "pad_x1"), ("hsg_out_w / 2", "leg_y0 + link_t"), ("pad_bot_z", "pad_top_z")),
        B.box(arm, "L0_PadM", ("pad_x0", "pad_x1"), ("-leg_y0 - link_t", "-hsg_out_w / 2"), ("pad_bot_z", "pad_top_z")),
        B.box(arm, "L0_PostP", ("-j1_arm_w / 2", "j1_arm_w / 2"), ("post_y0", "post_y0 + link_t"), ("piv1_bot_z", "-base_t")),
        B.box(arm, "L0_PivotArm", ("-j1_arm_w / 2", "j1_arm_w / 2"), (Z0, "post_y0 + link_t"), ("piv1_bot_z", "piv1_top_z")),
        B.cyl_z(arm, "L0_PivotBoss", Z0, Z0, "piv_boss_r", ("piv1_bot_z", "piv1_top_z")),
    ]
    base = B.fuse(arm, "L0_Additive", add)
    holes = [B.cyl_z(arm, "L0_PivotHole", Z0, Z0, "piv_hole_r", ("piv1_bot_z - " + ext, "piv1_top_z + " + ext))]
    for sx, xh in (("1", "bolt_xh1"), ("2", "bolt_xh2")):
        for sy, y in (("P", "tab_yc"), ("M", "-tab_yc")):
            holes.append(B.cyl_z(arm, "L0_Bolt%s%s" % (sx, sy), "-" + xh, y, "bolt_r", ("pad_bot_z - " + ext, "pad_top_z + " + ext)))
    return B.cut(arm, "L0_BaseBracket", "[개념] L0 본체 브래킷 (J1 고정부, 수동 피벗 팔 포함)", base, holes, BASE_C)


def build_l1(B, j1):
    ext = "cut_ext"
    t2 = "link_t / 2"
    add = [
        B.cyl_z(j1, "L1_Disc", Z0, Z0, "j1_disc_r", ("disc_bot_z", "disc_top_z")),
        B.cyl_z(j1, "L1_Hub", Z0, Z0, "hub_d / 2", ("hub1_bot_z", "disc_bot_z")),
        B.box(j1, "L1_Plate", ("j2_off_x - l1_hx", "j2_off_x + l1_hx"), ("l1_plane_y - " + t2, "l1_plane_y + " + t2), ("l1_plate_z0", "l1_plate_z1")),
        B.box(j1, "L1_RibP", ("j2_off_x + l1_hx - rib_t", "j2_off_x + l1_hx"),
              ("l1_plane_y - j2_boss_sign * " + t2, "l1_plane_y - j2_boss_sign * (" + t2 + " + rib_h)"), ("l1_plate_z0", "disc_bot_z")),
        B.box(j1, "L1_RibM", ("j2_off_x - l1_hx", "j2_off_x - l1_hx + rib_t"),
              ("l1_plane_y - j2_boss_sign * " + t2, "l1_plane_y - j2_boss_sign * (" + t2 + " + rib_h)"), ("l1_plate_z0", "disc_bot_z")),
    ]
    body = B.fuse(j1, "L1_Additive", add)
    yy = ("l1_plane_y - " + t2 + " - " + ext, "l1_plane_y + " + t2 + " + " + ext)
    holes = [
        B.cyl_z(j1, "L1_ShaftHole", Z0, Z0, "shaft_hole_r", ("hub1_bot_z - " + ext, "disc_top_z + " + ext)),
        B.cyl_y(j1, "L1_BossHole", "j2_off_x", "-l1_drop", "boss_hole_r", yy),
    ]
    for sx, xh in (("1", "bolt_xh1"), ("2", "bolt_xh2")):
        for sy, x in (("P", "j2_off_x + tab_yc"), ("M", "j2_off_x - tab_yc")):
            holes.append(B.cyl_y(j1, "L1_Bolt%s%s" % (sx, sy), x, "-l1_drop + " + xh, "bolt_r", yy))
    for sy, x in (("P", "j2_off_x + piv_w / 4"), ("M", "j2_off_x - piv_w / 4")):
        holes.append(B.cyl_y(j1, "L1_PivBolt" + sy, x, "-l1_drop + j2_piv_z", "bolt_r", yy))
    return B.cut(j1, "L1_Part", "[개념] L1 링크 (J1 구동부 + J2 고정 판)", body, holes, L1_C)


def build_pivot(B, parent, tag, label, ax_x, ax_z, post_z, s, plane_y, plate_face_y):
    """수동 피벗 브릿지: 기둥(고정 판 면 → 피벗 판) + 피벗 판 + 부싱 보스.
    s = 구동 판 바깥 방향(+1/−1), plane_y = 구동 판 중심면 Y, plate_face_y = 고정 판에서 구동 쪽을 향한 면 Y."""
    t2 = "link_t / 2"
    p0 = "(%s) + (%s) * (%s + hub_boss_h + piv_gap)" % (plane_y, s, t2)
    p1 = "(%s) + (%s) * (%s + hub_boss_h + piv_gap + link_t)" % (plane_y, s, t2)
    xs = ("(%s) - piv_w / 2" % ax_x, "(%s) + piv_w / 2" % ax_x)
    add = [
        B.box(parent, tag + "_Post", xs, (plate_face_y, p1), ("(%s) - piv_h / 2" % post_z, "(%s) + piv_h / 2" % post_z)),
        B.box(parent, tag + "_Plate", xs, (p0, p1), (ax_z, "(%s) + piv_h / 2" % post_z)),
        B.cyl_y(parent, tag + "_Boss", ax_x, ax_z, "piv_boss_r", (p0, p1)),
    ]
    body = B.fuse(parent, tag + "_Additive", add)
    holes = [B.cyl_y(parent, tag + "_Hole", ax_x, ax_z, "piv_hole_r", (p0 + " - cut_ext", p1 + " + cut_ext"))]
    return B.cut(parent, tag + "_PivotBridge", label, body, holes, PIV_C)


def build_plate_link(B, parent, tag, label, L, s, head_x0, head_x1, rib_x1, color, bridge_z=None, bridge_x=None):
    """L2 / L3: 회전 패드(허브 보스) — 막대 — 머리(다음 하우징을 탭 위에서 잡음). s = 구동 판 바깥(허브·리브) 방향."""
    t2 = "link_t / 2"
    yy = ("-" + t2, t2)
    ext = "cut_ext"
    add = [
        B.cyl_y(parent, tag + "_Pad", Z0, Z0, "link_end_r", yy),
        B.box(parent, tag + "_Bar", (Z0, L), yy, ("-link_w / 2", "link_w / 2")),
        B.box(parent, tag + "_Head", (head_x0, head_x1), yy, ("-head_hz", "head_hz")),
        B.cyl_y(parent, tag + "_Hub", Z0, Z0, "hub_d / 2", ("(%s) * %s" % (s, t2), "(%s) * (%s + hub_boss_h)" % (s, t2))),
        B.box(parent, tag + "_RibA", ("rib_x0", rib_x1), ("(%s) * %s" % (s, t2), "(%s) * (%s + rib_h)" % (s, t2)), ("link_w / 2 - rib_t", "link_w / 2")),
        B.box(parent, tag + "_RibB", ("rib_x0", rib_x1), ("(%s) * %s" % (s, t2), "(%s) * (%s + rib_h)" % (s, t2)), ("-link_w / 2", "-link_w / 2 + rib_t")),
    ]
    body = B.fuse(parent, tag + "_Additive", add)
    thru = ("-(%s + hub_boss_h + %s)" % (t2, ext), "%s + hub_boss_h + %s" % (t2, ext))
    holes = [
        B.cyl_y(parent, tag + "_ShaftHole", Z0, Z0, "shaft_hole_r", thru),
        B.cyl_y(parent, tag + "_BossHole", L, Z0, "boss_hole_r", ("-" + t2 + " - " + ext, t2 + " + " + ext)),
    ]
    for sx, xh in (("1", "bolt_xh1"), ("2", "bolt_xh2")):
        for sz, z in (("P", "tab_yc"), ("M", "-tab_yc")):
            holes.append(B.cyl_y(parent, "%s_Bolt%s%s" % (tag, sx, sz), "(%s) - %s" % (L, xh), z, "bolt_r", ("-" + t2 + " - " + ext, t2 + " + " + ext)))
    if bridge_z:
        for sx, x in (("P", "(%s) + piv_w / 4" % bridge_x), ("M", "(%s) - piv_w / 4" % bridge_x)):
            holes.append(B.cyl_y(parent, "%s_PivBolt%s" % (tag, sx), x, bridge_z, "bolt_r", ("-" + t2 + " - " + ext, t2 + " + " + ext)))
    return B.cut(parent, tag + "_Part", label, body, holes, color)  # A1 골격 중심선(L2_Link, L3_Link)과 이름이 겹치지 않게 _Part


def build_a3(doc):
    B = Builder(doc)
    arm, j1, j2, j3 = (doc.getObject(n) for n in ("Arm_Assembly", "J1_Yaw", "J2_Pitch", "J3_Pitch"))
    out = {}
    out["L0"] = build_base(B, arm)
    out["L1"] = build_l1(B, j1)
    out["P2"] = build_pivot(B, j1, "J2", "[개념] J2 수동 피벗 브릿지 (L1에 체결, 구동 판 바깥 지지)",
                            "j2_off_x", "-l1_drop", "-l1_drop + j2_piv_z", "j2_boss_sign", "j2_off_y",
                            "l1_plane_y + j2_boss_sign * link_t / 2")
    out["L2"] = build_plate_link(B, j2, "L2", "[개념] L2 링크 (J2 구동부 + J3 고정 판)", "l2_len", "j2_boss_sign",
                                 "l2_head_x0", "l2_head_x1", "rib_x1_l2", L2_C, bridge_z="j3_piv_z", bridge_x="l2_len")
    out["P3"] = build_pivot(B, j2, "J3", "[개념] J3 수동 피벗 브릿지 (L2 머리에 체결, 구동 판 바깥 지지)",
                            "l2_len", Z0, "j3_piv_z", "j3_boss_sign", "j3_off_y", "j3_boss_sign * link_t / 2")
    out["L3"] = build_plate_link(B, j3, "L3", "[개념] L3 링크 (J3 구동부 + J4 고정 판)", "l3_len", "j3_boss_sign",
                                 "l3_head_x0", "l3_head_x1", "rib_x1_l3", L3_C)
    return out


def main():
    doc = App.getDocument(DOC_NAME)
    extend_params(doc)
    out = build_a3(doc)
    doc.recompute()
    if App.GuiUp:
        # A2 자리 표시 중 링크 형상으로 대체된 것은 숨김 (층 슬래브, 수동 피벗 자리)
        for n in (1, 2, 3, 4):
            for name in ("Layer_Stator_J%d" % n, "Layer_Rotor_J%d" % n, "IF04_PivotZone_J%d" % n,
                         "CableExit_J%d" % n, "CableDir_J%d" % n):
                doc.getObject(name).ViewObject.Visibility = False
            doc.getObject("H%d_Housing" % n).ViewObject.ShapeMaterial.Transparency = 0.55
    doc.save()
    return doc, out


if __name__ == "__main__":
    main()
