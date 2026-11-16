# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — PRD-12 A2: 하우징 4개 배치 (FreeCAD 1.1)

arm-concept.FCStd (A1 골격) 위에 추가한다.
  - Params 에 A2 행 추가, A1 입력이던 l1_drop / j3_off_y / tcp_off_y 를 '배치에서 도출한 값'으로 교체 (alias 유지)
  - housing_mg90s#Housing_Body 를 App::Link 로 J1~J4 에 배치 (원본 수정 없음)
  - 인터페이스 자리 표시(탭·허브·층·피벗·케이블) — 설계된 부품이 아님 ([자리표시] 라벨, 반투명)
  - 서보 참조(mg90s_ref#Servo_Body) 링크: 하우징별, 기본 숨김

원칙
  - 이미 A2가 적용된 파일이면(link_t alias 존재) 아무것도 바꾸지 않고 중단한다.
  - 모든 위치·방향·크기는 Params alias. 링크·그리퍼는 만들지 않는다 (A3, A4).
  - 하우징은 해당 관절의 '고정부' 좌표계의 자식이다 (H1: Arm_Assembly, H2: J1_Yaw, H3: J2_Pitch, H4: J3_Pitch).
    구동부 = 출력축 보스 바깥 층(회전 링크 판), 고정부 = 탭 높이 층(고정 링크 판).
"""
import os

import FreeCAD as App

try:
    _SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _SCRIPT_DIR = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts"
COMP_DIR = os.path.normpath(os.path.join(_SCRIPT_DIR, "..", ".."))
ASM_PATH = os.path.normpath(os.path.join(_SCRIPT_DIR, "..", "arm-concept.FCStd"))
HSG_PATH = os.path.join(COMP_DIR, "housing-mg90s", "housing-mg90s.FCStd")
REF_PATH = os.path.join(COMP_DIR, "servo-ref", "mg90s-ref.FCStd")
DOC_NAME, HSG_DOC, REF_DOC = "arm_concept", "housing_mg90s", "mg90s_ref"

STATUS_COLOR = {
    "GIVEN": (0.80, 0.88, 1.00), "MEASURED": (0.80, 1.00, 0.80), "CALC": (0.88, 0.88, 0.88),
    "ASSUMED": (1.00, 0.95, 0.65), "TBD": (1.00, 0.78, 0.78), "POSE": (0.85, 0.80, 1.00),
}
SECTION_COLOR = (0.30, 0.35, 0.45)


def S(t):
    return ("#", t)


def R(alias, expr, unit, status, src, desc):
    return (alias, expr, unit, status, src, desc)


def H(alias):
    return "=housing_mg90s#Params." + alias


ROWS = [
    S("A2 하우징 참조 — housing_mg90s#Params (PRD-04 S1 외형, PROVISIONAL)"),
    R("hsg_z_cav_bot", H("hsg_z_cav_bot"), "mm", "CALC", "housing_mg90s", "하우징 림 면 높이 (하우징 좌표, 보스와 반대쪽 끝)"),
    R("hsg_z_boss_out", H("hsg_z_boss_out"), "mm", "CALC", "housing_mg90s", "하우징 보스 바깥 끝 높이"),
    R("hsg_out_x0", H("hsg_out_x0"), "mm", "CALC", "housing_mg90s", "하우징 외형 −x_h 끝 (짧은 쪽)"),
    R("hsg_out_x1", H("hsg_out_x1"), "mm", "CALC", "housing_mg90s", "하우징 외형 +x_h 끝 (긴 쪽, 케이블·PG9 쪽)"),
    R("hsg_out_w", H("hsg_out_w"), "mm", "CALC", "housing_mg90s", "하우징 외형 폭 (y_h)"),
    S("A2 층 구조·판 — 전부 ASSUMED"),
    R("link_t", "=4 mm", "mm", "ASSUMED", "PRD-12 A2 (A1의 12는 1차 개념 모델의 링크 단면 두께였고 판 두께가 아님)",
      "링크 판 두께. MG90S 저토크·경량화 요구로 4 mm부터 검토, 보강(리브)은 A3"),
    R("hub_gap", "=2 mm", "mm", "ASSUMED", "PRD-12 A2", "보스 끝 ~ 회전 링크 판 아래면 틈 (와셔·마찰 여유)"),
    R("lug_t", "=4 mm", "mm", "ASSUMED", "PRD-04 §6 IF-01 v0", "마운팅 탭 두께 (자리 표시)"),
    R("lug_prot", "=6 mm", "mm", "ASSUMED", "PRD-04 §6 IF-01 v0", "탭이 하우징 측면(±y_h)에서 튀어나온 길이 (자리 표시)"),
    R("lug_len", "=20 mm", "mm", "ASSUMED", "PRD-12 A2", "탭 길이 (x_h 방향, 자리 표시)"),
    R("layer_min_gap", "=1 mm", "mm", "ASSUMED", "PRD-12 A2", "고정 판 윗면 ~ 회전 판 아래면 최소 틈"),
    R("stator_plate_side", "=1", "-", "ASSUMED", "PRD-12 Q-A2-2", "고정 링크 판 위치: +1 = 탭 위 (볼트 머리는 탭 아래), −1 = 탭 아래"),
    R("j1_z_tab", "=-8 mm", "mm", "ASSUMED", "PRD-12 A2", "J1 고정 판(본체 브래킷) 층 높이 (하우징 좌표) — 림 쪽에 두어 브래킷 다리를 짧게"),
    R("j2_z_tab", "=26 mm", "mm", "ASSUMED", "PRD-12 Q-05", "J2 고정 판(L1) 층 = 탭 높이"),
    R("j3_z_tab", "=26 mm", "mm", "ASSUMED", "PRD-12 Q-05", "J3 고정 판(L2) 층"),
    R("j4_z_tab", "=26 mm", "mm", "ASSUMED", "PRD-12 Q-05", "J4 고정 판(L3) 층"),
    S("A2 하우징 방향 — 보스 방향 O-2 교대 (아직 확정 구조 아님, 파라미터로 변경)"),
    R("j2_boss_sign", "=1", "-", "ASSUMED", "PRD-12 Q-A2-1 (O-2)", "J2 보스(구동 링크 판) 방향: +1 = +Y, −1 = −Y"),
    R("j3_boss_sign", "=-1", "-", "ASSUMED", "PRD-12 Q-A2-1 (O-2)", "J3 보스 방향"),
    R("j4_boss_sign", "=1", "-", "ASSUMED", "PRD-12 Q-A2-1 (O-2)", "J4 보스 방향"),
    R("j1_hsg_ry", "=180 deg", "deg", "ASSUMED", "PRD-12 §14.3", "H1 기준 방향: Y축 180° 회전 → 보스가 아래(−Z), 긴 쪽이 −X (본체 중심 쪽)"),
    R("j1_hsg_roll", "=0 deg", "deg", "ASSUMED", "PRD-12 §14.3", "H1 롤 (z_h 둘레)"),
    R("j2_hsg_roll", "=-90 deg", "deg", "ASSUMED", "PRD-12 §14.3", "H2 롤: 긴 쪽이 위(+Z, L1·J1 쪽)"),
    R("j3_hsg_roll", "=180 deg", "deg", "ASSUMED", "PRD-12 §14.3", "H3 롤: 긴 쪽이 L2 뒤쪽(−X, J2 쪽)"),
    R("j4_hsg_roll", "=180 deg", "deg", "ASSUMED", "PRD-12 §14.3", "H4 롤: 긴 쪽이 L3 뒤쪽(−X, J3 쪽)"),
    S("A2 하우징 미세 조정 — 부모 관절 프레임 기준, 기본 0 (조정해도 FK 오프셋은 따라가지 않음)"),
]
for _n in (1, 2, 3, 4):
    for _c in ("dx", "dy", "dz"):
        ROWS.append(R("j%d_hsg_%s" % (_n, _c), "=0 mm", "mm", "ASSUMED", "수동 보정", "H%d %s 보정" % (_n, _c)))
ROWS += [
    S("A2 J1 장착·서비스 접근 (뚜껑이 본체 쪽을 향함)"),
    R("base_t", "=6 mm", "mm", "ASSUMED", "PRD-12 §14.6", "본체 브래킷 판 두께 (본체 하단 ~ 판 아래면, 자리 표시)"),
    R("h1_service_gap", "=10 mm", "mm", "ASSUMED", "PRD-12 Q-A2-4", "브래킷 판 아래면 ~ H1 뚜껑 바깥면 서비스 틈 (탭 볼트를 풀어 팔 전체를 내리면 뚜껑 면이 노출)"),
    R("hsg_lid_extra", "=5 mm", "mm", "ASSUMED", "PRD-04 §12.2 (뚜껑 3 + 개스킷 TBD)", "림 쪽 뚜껑·개스킷 자리 (설계 아님, 높이 계산에만 사용)"),
    R("h2_clear", "=3 mm", "mm", "ASSUMED", "PRD-12 A2", "J1 회전 판 아래면 ~ H2 윗부분 틈"),
    R("l1_drop_trim", "=0 mm", "mm", "ASSUMED", "수동 보정", "l1_drop 도출값에 더하는 보정"),
    S("A2 자리 표시 크기·위치 — 표시용, 설계 값이 아님"),
    R("hsg_gland_z", "=-5 mm", "mm", "ASSUMED", "PRD-04 §4 예상 (z ≥ −5)", "PG9 중심 높이 (하우징 좌표, 케이블 방향 표시용)"),
    R("layer_vis_size", "=50 mm", "mm", "ASSUMED", "표시용", "층 슬래브 한 변 크기"),
    R("hub_d", "=14 mm", "mm", "ASSUMED", "PRD-04 hsg_coupler_d", "허브·커플러 자리 지름"),
    R("pivot_d", "=8 mm", "mm", "ASSUMED", "표시용", "수동 피벗 자리 지름"),
    R("pivot_h", "=6 mm", "mm", "ASSUMED", "표시용", "수동 피벗 자리 높이"),
    R("arrow_len", "=10 mm", "mm", "ASSUMED", "표시용", "케이블 방향 화살표 길이"),
    R("arrow_r", "=3 mm", "mm", "ASSUMED", "표시용", "케이블 방향 마커 반지름"),
    S("A2 도출 (CALC) — 층 구조와 배치"),
    R("rotor_c", "=hsg_z_boss_out + hub_gap + link_t / 2", "mm", "CALC", "층 식", "구동(회전) 링크 판 중심 높이 (하우징 좌표)"),
]
for _n in (1, 2, 3, 4):
    ROWS.append(R("stator_c_j%d" % _n,
                  "=j%d_z_tab + (stator_plate_side == 1 ? link_t / 2 : -lug_t - link_t / 2)" % _n,
                  "mm", "CALC", "층 식", "J%d 고정 링크 판 중심 높이" % _n))
for _n in (1, 2, 3, 4):
    ROWS.append(R("layer_delta_j%d" % _n, "=rotor_c - stator_c_j%d" % _n, "mm", "CALC", "층 식",
                  "J%d 회전 판 − 고정 판 중심 간격 (축 방향)" % _n))
ROWS += [
    R("l1_drop_min", "=base_t + h1_service_gap + hsg_lid_extra - hsg_z_cav_bot + hsg_z_boss_out + hub_gap + link_t + h2_clear + hsg_out_x1",
      "mm", "CALC", "층 식",
      "J2 축이 본체 장착 평면 아래로 가야 하는 최소 거리: 브래킷 + 서비스 틈 + 뚜껑 + H1 깊이 + 회전 판 + H2 윗부분(긴 쪽 위) + 틈"),
    R("h1_z0", "=-base_t - h1_service_gap - hsg_lid_extra + hsg_z_cav_bot", "mm", "CALC", "층 식",
      "H1 원점(J1 축 ∩ z_h = 0) 높이: 장착 평면 기준 (아래가 −)"),
    R("h2_y", "=j2_off_y - j2_boss_sign * rotor_c", "mm", "CALC", "층 식", "H2 원점 Y (J1 프레임): L2 판 중심면이 j2_off_y에 오도록"),
    R("h3_y", "=-j3_boss_sign * stator_c_j3", "mm", "CALC", "층 식", "H3 원점 Y (J2 프레임): 고정 판이 L2 판 중심면(y = 0)에 오도록"),
    R("h4_y", "=-j4_boss_sign * stator_c_j4", "mm", "CALC", "층 식", "H4 원점 Y (J3 프레임): 고정 판이 L3 판 중심면(y = 0)에 오도록"),
    R("j2_boss_rx", "=-90 deg * j2_boss_sign", "deg", "CALC", "방향 식", "H2 보스 방향 회전 (X축 둘레)"),
    R("j3_boss_rx", "=-90 deg * j3_boss_sign", "deg", "CALC", "방향 식", "H3 보스 방향 회전 (X축 둘레)"),
    R("j4_boss_rx", "=-90 deg * j4_boss_sign", "deg", "CALC", "방향 식", "H4 보스 방향 회전 (X축 둘레)"),
    R("lug_x0", "=(hsg_out_x0 + hsg_out_x1) / 2 - lug_len / 2", "mm", "CALC", "표시 식", "탭·고정 층 슬래브의 x_h 시작 위치 (하우징 중앙)"),
    R("fk_lateral_total", "=j2_off_y + j3_off_y + tcp_off_y", "mm", "CALC", "FK", "TCP 옆 방향 편차 합 (0이면 TCP가 J1 축 평면 위: 요 + 평면 2링크 IK)"),
    S("A2 검사 — 음수면 위반"),
    R("chk_l1_drop", "=l1_drop - l1_drop_min", "mm", "CALC", "", "l1_drop이 하우징 배치 최소값 이상인가"),
]
for _n in (1, 2, 3, 4):
    ROWS.append(R("chk_layer_gap_j%d" % _n, "=layer_delta_j%d - link_t - layer_min_gap" % _n, "mm", "CALC", "",
                  "J%d 고정 판과 회전 판 사이 틈 − 최소 틈 (음수 = 층이 겹침)" % _n))

# A1 에서 입력이던 값 → 도출값 (alias 유지). (alias, 새 식, 출처, 설명)
CONVERT = {
    "l1_drop": ("=l1_drop_min + l1_drop_trim", "A2: 하우징 배치에서 도출", "L1: 장착 평면 ~ J2 축 수직 거리 (도출값 + l1_drop_trim)"),
    "j3_off_y": ("=j3_boss_sign * layer_delta_j3", "A2: 층 구조에서 도출", "J3 축(= L3 판 중심면)의 Y 이동 = 보스 방향 × (회전 판 − 고정 판 간격)"),
    "tcp_off_y": ("=j4_boss_sign * layer_delta_j4", "A2: 층 구조에서 도출", "그리퍼 판 중심면(J4 회전 판)의 Y 이동 = 보스 방향 × 층 간격 (그리퍼 형상은 A4)"),
}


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
    if sh.getCellFromAlias("link_t"):
        raise RuntimeError("이미 A2가 적용된 파일입니다 (link_t alias 존재). 중단합니다.")
    last = max(int(c[1:]) for c in sh.getUsedCells() if c.startswith("A"))
    _write_rows(sh, ROWS, last + 1)
    for alias, (expr, src, desc) in CONVERT.items():
        cell = sh.getCellFromAlias(alias)
        row = cell[1:]
        sh.set(cell, expr)
        sh.set("D" + row, "'CALC")
        sh.set("E" + row, "'" + src)
        sh.set("F" + row, "'" + desc)
        for col in "BD":
            sh.setBackground(col + row, STATUS_COLOR["CALC"])
    doc.recompute()


# ---------------------------------------------------------------------------
# 객체 도우미
# ---------------------------------------------------------------------------
def make_frame(doc, parent, name, label=None, axis=None, angle_expr=None, base=None):
    part = doc.addObject("App::Part", name)
    part.Label = label or name
    parent.addObject(part)
    if axis is not None:
        part.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(*axis), 0))
        part.setExpression(".Placement.Rotation.Angle", angle_expr)
    for comp, expr in (base or {}).items():
        part.setExpression(".Placement.Base." + comp, expr)
    return part


def _style(obj, color, transparency):
    if App.GuiUp:
        obj.ViewObject.ShapeColor = color
        obj.ViewObject.Transparency = transparency


def marker_box(doc, parent, name, label, size, base, color, transparency=60):
    b = doc.addObject("Part::Box", name)
    b.Label = label
    parent.addObject(b)
    for prop, expr in zip(("Length", "Width", "Height"), size):
        b.setExpression(prop, expr)
    for comp, expr in zip("xyz", base):
        b.setExpression(".Placement.Base." + comp, expr)
    _style(b, color, transparency)
    return b


def marker_cyl(doc, parent, name, label, radius, height, base, color, transparency=60):
    c = doc.addObject("Part::Cylinder", name)
    c.Label = label
    parent.addObject(c)
    c.setExpression("Radius", radius)
    c.setExpression("Height", height)
    for comp, expr in zip("xyz", base):
        c.setExpression(".Placement.Base." + comp, expr)
    _style(c, color, transparency)
    return c


def marker_sphere(doc, parent, name, label, radius, base, color):
    s = doc.addObject("Part::Sphere", name)
    s.Label = label
    parent.addObject(s)
    s.setExpression("Radius", radius)
    for comp, expr in zip("xyz", base):
        s.setExpression(".Placement.Base." + comp, expr)
    _style(s, color, 0)
    return s


def marker_arrow(doc, parent, name, label, base, color):
    """+x_h 방향 원뿔 (z 축 원뿔을 Y 둘레 90° 회전)."""
    c = doc.addObject("Part::Cone", name)
    c.Label = label
    parent.addObject(c)
    c.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(0, 1, 0), 90))
    c.setExpression("Radius1", "Params.arrow_r")
    c.setExpression("Radius2", "0 mm")
    c.setExpression("Height", "Params.arrow_len")
    for comp, expr in zip("xyz", base):
        c.setExpression(".Placement.Base." + comp, expr)
    _style(c, color, 0)
    return c


ORANGE, BLUE, GREEN, PURPLE, RED = (1.0, 0.55, 0.10), (0.20, 0.40, 0.95), (0.20, 0.75, 0.35), (0.65, 0.30, 0.85), (0.90, 0.15, 0.15)


def place_housing(doc, n, parent, base, boss_axis, boss_expr, roll_expr, housing, servo, tag):
    """하우징 n 을 부모(고정부) 프레임에 배치하고 자리 표시를 붙인다. 반환: (outer, orient, housing_link, servo_link)."""
    outer = make_frame(doc, parent, "H%d_Mount" % n, "H%d_Mount (J%d 하우징 위치·보스 방향)" % (n, n),
                       axis=boss_axis, angle_expr=boss_expr, base=base)
    orient = make_frame(doc, outer, "H%d_Orient" % n, "H%d_Orient (롤)" % n, axis=(0, 0, 1), angle_expr=roll_expr)
    hl = doc.addObject("App::Link", "H%d_Housing" % n)
    hl.setLink(housing)
    hl.Label = "H%d_Housing (J%d 고정부, PRD-04 S1 PROVISIONAL)" % (n, n)
    orient.addObject(hl)
    sl = doc.addObject("App::Link", "H%d_ServoRef" % n)
    sl.setLink(servo)
    sl.Label = "H%d_ServoRef (서보 참조, 기본 숨김)" % n
    orient.addObject(sl)

    iface = make_frame(doc, orient, "H%d_Interface" % n, "H%d_Interface [자리표시 — 설계된 부품 아님]" % n)
    z_tab = "Params.j%d_z_tab" % n
    sc = "Params.stator_c_j%d" % n
    sz = "Params.layer_vis_size"
    cx = "Params.lug_x0 + Params.lug_len / 2"
    # IF01 탭 자리 (±y_h)
    for sign, ylab, ybase in (("P", "+y_h", "Params.hsg_out_w / 2"), ("M", "−y_h", "-Params.hsg_out_w / 2 - Params.lug_prot")):
        marker_box(doc, iface, "IF01_TabZone_J%d_%s" % (n, sign), "[자리표시] IF01 탭 자리 J%d (%s)" % (n, ylab),
                   ("Params.lug_len", "Params.lug_prot", "Params.lug_t"), ("Params.lug_x0", ybase, z_tab + " - Params.lug_t"), ORANGE)
    # 고정·구동 링크 판 층 (슬래브)
    marker_box(doc, iface, "Layer_Stator_J%d" % n, "[자리표시] 고정 링크 판 층 J%d (두께 link_t, 미설계)" % n,
               (sz, sz, "Params.link_t"), ("(" + cx + ") - " + sz + " / 2", "-" + sz + " / 2", sc + " - Params.link_t / 2"), ORANGE, 75)
    marker_box(doc, iface, "Layer_Rotor_J%d" % n, "[자리표시] 구동 링크 판 층 J%d (두께 link_t, 미설계)" % n,
               (sz, sz, "Params.link_t"), ("-" + sz + " / 2", "-" + sz + " / 2", "Params.rotor_c - Params.link_t / 2"), BLUE, 75)
    # IF02 허브·커플러 자리 (보스 끝 ~ 회전 판 윗면)
    marker_cyl(doc, iface, "IF02_HubZone_J%d" % n, "[자리표시] IF02 허브·커플러 자리 J%d" % n, "Params.hub_d / 2",
               "Params.rotor_c + Params.link_t / 2 - Params.hsg_z_boss_out", ("0 mm", "0 mm", "Params.hsg_z_boss_out"), GREEN, 40)
    # IF04 수동 피벗 자리 (회전 판 바깥)
    marker_cyl(doc, iface, "IF04_PivotZone_J%d" % n, "[자리표시] IF04 수동 피벗 자리 J%d" % n, "Params.pivot_d / 2", "Params.pivot_h",
               ("0 mm", "0 mm", "Params.rotor_c + Params.link_t / 2 + Params.layer_min_gap"), PURPLE, 40)
    # 케이블(PG9) 방향
    marker_sphere(doc, iface, "CableExit_J%d" % n, "[자리표시] PG9 케이블 출구 J%d" % n, "Params.arrow_r",
                  ("Params.hsg_out_x1", "0 mm", "Params.hsg_gland_z"), RED)
    marker_arrow(doc, iface, "CableDir_J%d" % n, "[자리표시] PG9 케이블 방향 J%d (+x_h)" % n,
                 ("Params.hsg_out_x1", "0 mm", "Params.hsg_gland_z"), RED)
    return outer, orient, hl, sl, iface


def build_a2(doc):
    hdoc = App.getDocument(HSG_DOC) if HSG_DOC in App.listDocuments() else App.openDocument(HSG_PATH)
    sdoc = App.getDocument(REF_DOC) if REF_DOC in App.listDocuments() else App.openDocument(REF_PATH)
    housing, servo = hdoc.getObject("Housing_Body"), sdoc.getObject("Servo_Body")
    arm, j1, j2, j3 = (doc.getObject(n) for n in ("Arm_Assembly", "J1_Yaw", "J2_Pitch", "J3_Pitch"))
    out = {}
    out[1] = place_housing(doc, 1, arm, {"x": "Params.j1_hsg_dx", "y": "Params.j1_hsg_dy", "z": "Params.h1_z0 + Params.j1_hsg_dz"},
                           (0, 1, 0), "Params.j1_hsg_ry", "Params.j1_hsg_roll", housing, servo, "J1")
    out[2] = place_housing(doc, 2, j1, {"x": "Params.j2_off_x + Params.j2_hsg_dx", "y": "Params.h2_y + Params.j2_hsg_dy",
                                         "z": "-Params.l1_drop + Params.j2_hsg_dz"},
                           (1, 0, 0), "Params.j2_boss_rx", "Params.j2_hsg_roll", housing, servo, "J2")
    out[3] = place_housing(doc, 3, j2, {"x": "Params.l2_len + Params.j3_hsg_dx", "y": "Params.h3_y + Params.j3_hsg_dy",
                                         "z": "Params.j3_hsg_dz"},
                           (1, 0, 0), "Params.j3_boss_rx", "Params.j3_hsg_roll", housing, servo, "J3")
    out[4] = place_housing(doc, 4, j3, {"x": "Params.l3_len + Params.j4_hsg_dx", "y": "Params.h4_y + Params.j4_hsg_dy",
                                         "z": "Params.j4_hsg_dz"},
                           (1, 0, 0), "Params.j4_boss_rx", "Params.j4_hsg_roll", housing, servo, "J4")
    return out


def style_a2(doc, out):
    if not App.GuiUp:
        return
    for n, (outer, orient, hl, sl, iface) in out.items():
        for link, color, tr in ((hl, (0.62, 0.64, 0.68), 0.15), (sl, (0.45, 0.55, 0.70), 0.0)):
            v = link.ViewObject
            v.OverrideMaterial = True
            v.ShapeMaterial.DiffuseColor = color
            v.ShapeMaterial.Transparency = tr
        sl.ViewObject.Visibility = False  # 서보 참조: 기본 숨김


def main():
    if DOC_NAME not in App.listDocuments():
        raise RuntimeError("arm_concept 문서가 열려 있어야 합니다 (A1 파일).")
    doc = App.getDocument(DOC_NAME)
    extend_params(doc)
    out = build_a2(doc)
    doc.recompute()
    style_a2(doc, out)
    doc.save()
    return doc, out


if __name__ == "__main__":
    main()
