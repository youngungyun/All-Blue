# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — PRD-12 A1: 개념 Assembly 골격 (FreeCAD 1.1)

A1 범위: Params 시트, 본체 참조, 관절 프레임(중첩 App::Part), 링크 중심선, 관절축·관절 마커, TCP 프레임, FK 결과 셀
         (하우징·링크 형상·그리퍼는 A2~A4)

원칙
  - arm-concept.FCStd 가 이미 있으면 아무것도 만들지 않고 중단한다 (덮어쓰기 금지).
  - 모든 길이·각도·오프셋은 Params 시트 alias. 형상·배치에 하드코딩 수치 없음.
  - J1·J2·J3 = 위치 제어 관절, J4 = 그리퍼 개폐 전용(IK 제외, A4에서 형상 연결).
  - 좌표계·부호·FK 정의는 arm_fk.py 및 PRD-12 §11 과 같다.
"""
import os

import FreeCAD as App

try:
    _SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _SCRIPT_DIR = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts"
ASM_DIR = os.path.normpath(os.path.join(_SCRIPT_DIR, ".."))
ASM_PATH = os.path.join(ASM_DIR, "arm-concept.FCStd")
DOC_NAME = "arm_concept"

STATUS_COLOR = {
    "GIVEN": (0.80, 0.88, 1.00), "MEASURED": (0.80, 1.00, 0.80), "CALC": (0.88, 0.88, 0.88),
    "ASSUMED": (1.00, 0.95, 0.65), "TBD": (1.00, 0.78, 0.78), "POSE": (0.85, 0.80, 1.00),
}
SECTION_COLOR = (0.30, 0.35, 0.45)
HEADER = ("이름", "값", "단위", "상태", "출처", "설명")


def S(title):
    return ("#", title)


def R(alias, expr, unit, status, src, desc):
    return (alias, expr, unit, status, src, desc)


ROWS = [
    S("관절각 입력 — 여기 값을 바꾸고 Ctrl+R (POSE: 설계값 아님)"),
    R("j1_deg", "=0 deg", "deg", "POSE", "사용자 입력", "J1 Yaw 각도 (+Z 축, 위에서 볼 때 반시계가 +)"),
    R("j2_deg", "=0 deg", "deg", "POSE", "사용자 입력", "J2 어깨 Pitch (+Y 축, + = L2가 아래로)"),
    R("j3_deg", "=0 deg", "deg", "POSE", "사용자 입력", "J3 팔꿈치 Pitch (+Y 축, + = L3가 L2에 대해 아래로 접힘)"),
    S("J4 그리퍼 개폐 — 위치 제어(IK) 관절이 아님, 개폐 전용 (A4에서 형상 연결)"),
    R("grip_deg", "=0 deg", "deg", "POSE", "사용자 입력", "J4 그리퍼 개폐각 (A4 전에는 형상에 연결되지 않음)"),
    R("J4 개폐각 범위", None, "deg", "TBD", "PRD-12 A4", "그리퍼 기구 결정 후"),
    S("관절 범위 — PRD-00 §3.2 (실측·작업 범위 검증 전까지 ASSUMED)"),
    R("j1_min", "=-90 deg", "deg", "ASSUMED", "PRD-00 §3.2", "J1 최소"),
    R("j1_max", "=90 deg", "deg", "ASSUMED", "PRD-00 §3.2", "J1 최대"),
    R("j2_min", "=0 deg", "deg", "ASSUMED", "PRD-00 §3.2", "J2 최소"),
    R("j2_max", "=90 deg", "deg", "ASSUMED", "PRD-00 §3.2", "J2 최대"),
    R("j3_min", "=0 deg", "deg", "ASSUMED", "PRD-00 §3.2", "J3 최소"),
    R("j3_max", "=135 deg", "deg", "ASSUMED", "PRD-00 §3.2", "J3 최대"),
    S("유효 관절각 — 입력을 범위로 잘라 낸 값 (형상은 이 값을 따른다)"),
    R("j1_eff", "=min(max(j1_deg; j1_min); j1_max)", "deg", "CALC", "j1_deg, 범위", "J1 유효각"),
    R("j2_eff", "=min(max(j2_deg; j2_min); j2_max)", "deg", "CALC", "j2_deg, 범위", "J2 유효각"),
    R("j3_eff", "=min(max(j3_deg; j3_min); j3_max)", "deg", "CALC", "j3_deg, 범위", "J3 유효각"),
    S("링크 길이·오프셋 — 모두 파라미터 (ASSUMED)"),
    R("l1_drop", "=70 mm", "mm", "ASSUMED", "PRD-12 A1 임시값", "L1: 장착 평면(본체 하단) ~ J2 축 수직 거리. A2·A3에서 하우징 크기에 맞춰 조정"),
    R("j2_off_x", "=0 mm", "mm", "ASSUMED", "PRD-12 Q-02", "어깨 오프셋 X: J1 축에서 J2 축까지 수평 전방 거리 (0 = J2 축이 J1 축과 만남, IK 단순)"),
    R("j2_off_y", "=0 mm", "mm", "ASSUMED", "PRD-12 Q-02", "어깨 오프셋 Y: J1 축에서 J2 축까지 좌우 거리 (0이 아니면 팔 평면이 J1 축에서 벗어남)"),
    R("l2_len", "=70 mm", "mm", "ASSUMED", "PRD-12 Q-01 (PRD-00 R-07)", "L2 축간 길이 (J2 ~ J3)"),
    R("j3_off_y", "=0 mm", "mm", "ASSUMED", "PRD-12 A2/A3에서 층 간격 반영", "J3 축의 Y 방향 이동 (L2 판과 L3 판의 층 차이)"),
    R("l3_len", "=70 mm", "mm", "ASSUMED", "PRD-12 Q-01 (PRD-00 R-07)", "L3 축간 길이 (J3 ~ 공구 장착점)"),
    S("공구(TCP) — 그리퍼는 공구 장착점 앞에 붙는다"),
    R("tcp_off", "=50 mm", "mm", "ASSUMED", "1차 개념 모델 손가락 길이 50", "공구 장착점 ~ TCP (L3 축 방향 전방 거리, 그리퍼 도달 길이 임시값)"),
    R("tcp_off_y", "=0 mm", "mm", "ASSUMED", "PRD-12 A4", "TCP의 Y 방향 이동 (L3 판 면 대비 그리퍼 중심)"),
    S("본체·장착 — 1차 개념 모델 값 계승"),
    R("hull_d", "=120 mm", "mm", "GIVEN", "1차 개념 모델 README", "본체 직경 (참조 형상)"),
    R("hull_len", "=300 mm", "mm", "GIVEN", "1차 개념 모델 README", "본체 길이 (X 방향, 참조 형상)"),
    R("mount_x", "=50 mm", "mm", "ASSUMED", "PRD-12 Q-03", "장착점 X 위치 (본체 중심 기준 전방), 높이는 본체 하단 −hull_d/2"),
    S("표시용 값 — 형상 설계 값이 아님"),
    R("axis_vis_len", "=60 mm", "mm", "ASSUMED", "표시용", "관절축 표시 선 길이"),
    R("joint_marker_r", "=5 mm", "mm", "ASSUMED", "표시용", "관절 마커(구) 반지름"),
    R("tcp_marker_r", "=3 mm", "mm", "ASSUMED", "표시용", "TCP 마커(구) 반지름"),
    R("eps_len", "=0.001 mm", "mm", "ASSUMED", "수치 보호", "길이 0인 선분이 생기지 않게 더하는 값 (오프셋이 0일 때)"),
    S("FK 결과 (스프레드시트 닫힌 식) — CAD TCP, arm_fk.py 와 비교하는 값"),
    R("fk_p1x", "=j2_off_x + l2_len * cos(j2_eff) + (l3_len + tcp_off) * cos(j2_eff + j3_eff)", "mm", "CALC", "닫힌 식", "J1 프레임에서 본 TCP X (요 회전 전)"),
    R("fk_p1y", "=j2_off_y + j3_off_y + tcp_off_y", "mm", "CALC", "닫힌 식", "J1 프레임에서 본 TCP Y"),
    R("fk_p1z", "=-l1_drop - l2_len * sin(j2_eff) - (l3_len + tcp_off) * sin(j2_eff + j3_eff)", "mm", "CALC", "닫힌 식", "장착 평면 기준 TCP Z"),
    R("fk_tcp_x", "=mount_x + fk_p1x * cos(j1_eff) - fk_p1y * sin(j1_eff)", "mm", "CALC", "닫힌 식", "TCP X (월드)"),
    R("fk_tcp_y", "=fk_p1x * sin(j1_eff) + fk_p1y * cos(j1_eff)", "mm", "CALC", "닫힌 식", "TCP Y (월드)"),
    R("fk_tcp_z", "=-hull_d / 2 + fk_p1z", "mm", "CALC", "닫힌 식", "TCP Z (월드)"),
    R("fk_w_p1x", "=j2_off_x + l2_len * cos(j2_eff) + l3_len * cos(j2_eff + j3_eff)", "mm", "CALC", "닫힌 식", "J1 프레임에서 본 공구 장착점 X"),
    R("fk_w_p1y", "=j2_off_y + j3_off_y", "mm", "CALC", "닫힌 식", "J1 프레임에서 본 공구 장착점 Y"),
    R("fk_w_p1z", "=-l1_drop - l2_len * sin(j2_eff) - l3_len * sin(j2_eff + j3_eff)", "mm", "CALC", "닫힌 식", "장착 평면 기준 공구 장착점 Z"),
    R("fk_w_x", "=mount_x + fk_w_p1x * cos(j1_eff) - fk_w_p1y * sin(j1_eff)", "mm", "CALC", "닫힌 식", "공구 장착점 X (월드)"),
    R("fk_w_y", "=fk_w_p1x * sin(j1_eff) + fk_w_p1y * cos(j1_eff)", "mm", "CALC", "닫힌 식", "공구 장착점 Y (월드)"),
    R("fk_w_z", "=-hull_d / 2 + fk_w_p1z", "mm", "CALC", "닫힌 식", "공구 장착점 Z (월드)"),
    R("fk_reach_r", "=sqrt(fk_p1x * fk_p1x + fk_p1y * fk_p1y)", "mm", "CALC", "닫힌 식", "J1 축에서 TCP까지 수평 거리"),
    R("fk_depth", "=-fk_p1z", "mm", "CALC", "닫힌 식", "본체 하단 아래로 TCP가 내려간 깊이 (양수 = 아래)"),
    S("검사 — 음수면 위반"),
    R("chk_j1_range", "=min(j1_deg - j1_min; j1_max - j1_deg)", "deg", "CALC", "", "J1 입력이 범위 안인가 (음수 = 범위 밖, 형상은 잘린 값을 따름)"),
    R("chk_j2_range", "=min(j2_deg - j2_min; j2_max - j2_deg)", "deg", "CALC", "", "J2 입력이 범위 안인가"),
    R("chk_j3_range", "=min(j3_deg - j3_min; j3_max - j3_deg)", "deg", "CALC", "", "J3 입력이 범위 안인가"),
    R("chk_lengths", "=min(min(l1_drop; l2_len); l3_len)", "mm", "CALC", "", "L1·L2·L3 길이가 양수인가 (0 이하 = 위반)"),
]


def fill_params(sheet):
    for col, text in zip("ABCDEF", HEADER):
        sheet.set(col + "1", "'" + text)
        sheet.setStyle(col + "1", "bold")
    r = 2
    for row in ROWS:
        if row[0] == "#":
            sheet.set("A{}".format(r), "'--- {} ---".format(row[1]))
            sheet.setStyle("A{}".format(r), "bold")
            for col in "ABCDEF":
                sheet.setBackground("{}{}".format(col, r), SECTION_COLOR)
                sheet.setForeground("{}{}".format(col, r), (1.0, 1.0, 1.0))
        else:
            name, value, unit, status, src, desc = row
            sheet.set("A{}".format(r), "'" + name)
            if value is not None:
                sheet.set("B{}".format(r), value)
                sheet.setAlias("B{}".format(r), name)
            sheet.set("C{}".format(r), "'" + unit)
            sheet.set("D{}".format(r), "'" + status)
            sheet.set("E{}".format(r), "'" + src)
            sheet.set("F{}".format(r), "'" + desc)
            for col in "BD":
                sheet.setBackground("{}{}".format(col, r), STATUS_COLOR[status])
        r += 1
    for col, width in zip("ABCDEF", (170, 110, 50, 80, 230, 520)):
        sheet.setColumnWidth(col, width)


# ---------------------------------------------------------------------------
# 객체 도우미 — 모든 위치·길이·각도는 Params 표현식
# ---------------------------------------------------------------------------
def make_frame(doc, parent, name, axis=None, angle_expr=None, base=None):
    """중첩 좌표계 App::Part. base = {'x': expr, 'y': expr, 'z': expr}, 회전 = axis 둘레 angle_expr."""
    part = doc.addObject("App::Part", name)
    part.Label = name
    if parent is not None:
        parent.addObject(part)
    if axis is not None:
        part.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(*axis), 0))
        part.setExpression(".Placement.Rotation.Angle", angle_expr)
    for comp, expr in (base or {}).items():
        part.setExpression(".Placement.Base." + comp, expr)
    return part


def make_line(doc, parent, name, p1, p2, color, width):
    """부모 좌표계 안의 선분. p1/p2 = (x, y, z) 표현식 문자열 (0 은 '0 mm')."""
    ln = doc.addObject("Part::Line", name)
    ln.Label = name
    parent.addObject(ln)
    for i, p in enumerate((p1, p2), start=1):
        for comp, expr in zip("XYZ", p):
            ln.setExpression("{}{}".format(comp, i), expr)
    if App.GuiUp:
        ln.ViewObject.LineColor = color
        ln.ViewObject.LineWidth = width
    return ln


def make_marker(doc, parent, name, radius_expr, color):
    sp = doc.addObject("Part::Sphere", name)
    sp.Label = name
    parent.addObject(sp)
    sp.setExpression("Radius", radius_expr)
    if App.GuiUp:
        sp.ViewObject.ShapeColor = color
    return sp


Z0 = "0 mm"
RED, GREEN, BLUE = (0.90, 0.20, 0.20), (0.20, 0.70, 0.25), (0.20, 0.35, 0.90)
YELLOW, ORANGE, GREY = (0.95, 0.80, 0.15), (1.00, 0.55, 0.10), (0.55, 0.55, 0.60)


def build_a1(doc):
    # 본체 참조: X 방향 원통, 중심이 원점
    hull = doc.addObject("Part::Cylinder", "Hull_Ref")
    hull.Label = "Hull_Ref (본체 참조)"
    hull.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(0, 1, 0), 90))
    hull.setExpression("Radius", "Params.hull_d / 2")
    hull.setExpression("Height", "Params.hull_len")
    hull.setExpression(".Placement.Base.x", "-Params.hull_len / 2")
    if App.GuiUp:
        hull.ViewObject.ShapeColor = GREY
        hull.ViewObject.Transparency = 80

    # 장착 좌표계: 본체 하단 접선 위
    arm = make_frame(doc, None, "Arm_Assembly", base={"x": "Params.mount_x", "z": "-Params.hull_d / 2"})
    # J1: Z 축 회전
    j1 = make_frame(doc, arm, "J1_Yaw", axis=(0, 0, 1), angle_expr="Params.j1_eff")
    # J2: J1 프레임 안에서 (오프셋, -l1_drop) 위치, Y 축 회전
    j2 = make_frame(doc, j1, "J2_Pitch", axis=(0, 1, 0), angle_expr="Params.j2_eff",
                    base={"x": "Params.j2_off_x", "y": "Params.j2_off_y", "z": "-Params.l1_drop"})
    # J3: J2 프레임 안에서 (l2_len, j3_off_y), Y 축 회전
    j3 = make_frame(doc, j2, "J3_Pitch", axis=(0, 1, 0), angle_expr="Params.j3_eff",
                    base={"x": "Params.l2_len", "y": "Params.j3_off_y"})
    # 공구 장착점 = J4 그리퍼 프레임 자리 (J4 는 개폐 전용, 위치 FK 에 포함하지 않음)
    tool = make_frame(doc, j3, "Tool_Mount_J4Frame", base={"x": "Params.l3_len"})
    tcp = make_frame(doc, tool, "TCP_Frame", base={"x": "Params.tcp_off", "y": "Params.tcp_off_y"})

    half = "Params.axis_vis_len / 2"
    # 관절축 표시선
    make_line(doc, j1, "Axis_J1", (Z0, Z0, half), (Z0, Z0, "-" + half), RED, 2)
    make_line(doc, j2, "Axis_J2", (Z0, "-" + half, Z0), (Z0, half, Z0), GREEN, 2)
    make_line(doc, j3, "Axis_J3", (Z0, "-" + half, Z0), (Z0, half, Z0), BLUE, 2)
    # L1: 수직 낙하 + 어깨 오프셋
    make_line(doc, j1, "L1_Drop", (Z0, Z0, Z0), (Z0, Z0, "-Params.l1_drop"), YELLOW, 6)
    make_line(doc, j1, "L1_ShoulderOffset", (Z0, Z0, "-Params.l1_drop"),
              ("Params.j2_off_x + Params.eps_len", "Params.j2_off_y", "-Params.l1_drop"), ORANGE, 6)
    # L2: J2 → J3 (+ 층 차이)
    make_line(doc, j2, "L2_Link", (Z0, Z0, Z0), ("Params.l2_len", Z0, Z0), YELLOW, 6)
    make_line(doc, j2, "L2_LayerJog", ("Params.l2_len", Z0, Z0),
              ("Params.l2_len", "Params.j3_off_y + Params.eps_len", Z0), ORANGE, 6)
    # L3: J3 → 공구 장착점
    make_line(doc, j3, "L3_Link", (Z0, Z0, Z0), ("Params.l3_len", Z0, Z0), YELLOW, 6)
    # 공구: 장착점 → TCP
    make_line(doc, tool, "Tool_Link", (Z0, Z0, Z0), ("Params.tcp_off", "Params.tcp_off_y + Params.eps_len", Z0), ORANGE, 4)
    # 관절 마커
    make_marker(doc, arm, "Marker_Mount", "Params.joint_marker_r", GREY)
    make_marker(doc, j2, "Marker_J2", "Params.joint_marker_r", GREEN)
    make_marker(doc, j3, "Marker_J3", "Params.joint_marker_r", BLUE)
    make_marker(doc, tool, "Marker_ToolMount", "Params.joint_marker_r", ORANGE)
    make_marker(doc, tcp, "Marker_TCP", "Params.tcp_marker_r", RED)
    return dict(hull=hull, arm=arm, j1=j1, j2=j2, j3=j3, tool=tool, tcp=tcp)


def main():
    if os.path.exists(ASM_PATH):
        raise RuntimeError("기존 파일이 있어 중단합니다 (덮어쓰기 금지): " + ASM_PATH)
    if DOC_NAME in App.listDocuments():
        raise RuntimeError("같은 이름의 문서가 열려 있어 중단합니다: " + DOC_NAME)
    os.makedirs(ASM_DIR, exist_ok=True)
    doc = App.newDocument(DOC_NAME)
    doc.Label = "arm-concept"
    doc.saveAs(ASM_PATH)
    sheet = doc.addObject("Spreadsheet::Sheet", "Params")
    fill_params(sheet)
    doc.recompute()
    objs = build_a1(doc)
    doc.recompute()
    doc.save()
    return doc, objs


if __name__ == "__main__":
    main()
