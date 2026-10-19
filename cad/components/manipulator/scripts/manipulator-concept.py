# -*- coding: utf-8 -*-
"""
All Blue 수중 로봇팔 1차 개념 모델 생성 스크립트 (FreeCAD 1.1)

- 모든 치수/관절각은 'Params' 스프레드시트에 있고, 형상과 배치는 expression으로 연결된다.
- 관절은 중첩 App::Part 좌표계로 구성되어, 관절각 셀을 바꾸고 재계산하면 하위 부품이 함께 움직인다.
  (실제 구동 시뮬레이션/구속 기반 조립은 아님. 아래 README 참조)

실행 방법
  1) FreeCAD GUI: 매크로 > 매크로 실행 에서 이 파일 선택
  2) 명령줄:     FreeCADCmd.exe manipulator-concept.py
  3) RPC/MCP:   이 파일 내용을 실행 (main() 호출)
"""
import math
import os

import FreeCAD as App
import Part

DOC_NAME = "manipulator_concept"

try:
    _SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _SCRIPT_DIR = r"C:\geonhee\AllBlue\cad\components\manipulator\scripts"
OUTPUT_PATH = os.path.normpath(os.path.join(_SCRIPT_DIR, "..", "models", "manipulator-concept.FCStd"))

# ---------------------------------------------------------------------------
# 파라미터 정의
# status:
#   GIVEN   - 요구사항에 명시된 값 (ROV 본체 참조 형상)
#   TEMP    - 요구사항에 '임시'로 명시된 값
#   ASSUMED - 요구사항에 없어 이번 모델링에서 임의로 가정한 값 (검토 필요)
#   POSE    - 현재 표시 자세 (설계값 아님)
#   CALC    - 다른 파라미터로부터 계산된 값
# ---------------------------------------------------------------------------
PARAMS = [
    # alias, value, unit, status, description
    ("hull_d", 120, "mm", "GIVEN", "ROV 본체 직경"),
    ("hull_len", 300, "mm", "GIVEN", "ROV 본체 길이 (X축)"),
    ("mount_x", 50, "mm", "ASSUMED", "본체 하단 장착점 X 위치 (본체 중심 기준)"),
    ("bracket_lx", 60, "mm", "ASSUMED", "고정 브래킷 X 길이"),
    ("bracket_ly", 50, "mm", "ASSUMED", "고정 브래킷 Y 폭"),
    ("bracket_h", 12, "mm", "ASSUMED", "고정 브래킷 두께 (Z)"),
    ("j1_r", 20, "mm", "ASSUMED", "J1 회전부 반지름"),
    ("j1_h", 25, "mm", "ASSUMED", "J1 회전부 높이"),
    ("j2_drop", 20, "mm", "ASSUMED", "J1 회전부 하단 ~ J2 축 거리"),
    ("yoke_t", 6, "mm", "ASSUMED", "J2 요크(클레비스) 판 두께"),
    ("hub_r", 14, "mm", "ASSUMED", "J2/J3 관절 허브 반지름"),
    ("hub_w", 36, "mm", "ASSUMED", "J2/J3 관절 허브 폭 (Y)"),
    ("link_w", 16, "mm", "ASSUMED", "링크 단면 폭 (Y)"),
    ("link_t", 12, "mm", "ASSUMED", "링크 단면 두께"),
    ("link1_len", 100, "mm", "TEMP", "첫 번째 링크 길이 (J2~J3 축간)"),
    ("link2_len", 100, "mm", "TEMP", "두 번째 링크 길이 (J3~그리퍼 브래킷)"),
    ("gb_len", 20, "mm", "ASSUMED", "그리퍼 고정 각도 브래킷 길이"),
    ("gb_angle", 0, "deg", "ASSUMED", "그리퍼 브래킷 고정 각도 (Link2 축 기준, 교체형)"),
    ("palm_r", 22, "mm", "ASSUMED", "그리퍼 팜(허브) 반지름"),
    ("palm_h", 15, "mm", "ASSUMED", "그리퍼 팜 높이"),
    ("hinge_r", 18, "mm", "ASSUMED", "손가락 힌지 반경 위치"),
    ("finger_len", 50, "mm", "TEMP", "손가락 길이"),
    ("finger_w", 8, "mm", "ASSUMED", "손가락 폭"),
    ("finger_t", 5, "mm", "ASSUMED", "손가락 두께"),
    ("j1_min", -90, "deg", "TEMP", "J1 Base Yaw 최소"),
    ("j1_max", 90, "deg", "TEMP", "J1 Base Yaw 최대"),
    ("j2_min", 0, "deg", "TEMP", "J2 Shoulder Pitch 최소"),
    ("j2_max", 90, "deg", "TEMP", "J2 Shoulder Pitch 최대"),
    ("j3_min", 0, "deg", "TEMP", "J3 Elbow Pitch 최소"),
    ("j3_max", 135, "deg", "TEMP", "J3 Elbow Pitch 최대"),
    ("grip_min", -15, "deg", "ASSUMED", "손가락 최소 개폐각 (닫힘)"),
    ("grip_max", 26, "deg", "ASSUMED", "손가락 최대 개폐각 (개구 ~80mm가 되도록 역산)"),
    ("j1_deg", 0, "deg", "POSE", "J1 현재 각도"),
    ("j2_deg", 30, "deg", "POSE", "J2 현재 각도 (0=수평 전방, +=아래로)"),
    ("j3_deg", 60, "deg", "POSE", "J3 현재 각도 (0=일직선, +=아래로 접힘)"),
    ("grip_deg", 26, "deg", "POSE", "그리퍼 개폐 입력 (세 손가락 공통)"),
]

CALCS = [
    ("grip_open_dia", "=2*(hinge_r + finger_len*sin(grip_max))", "mm", "CALC",
     "최대 개구 직경 (손가락 끝 중심 원 기준, 목표 ~80mm TEMP)"),
    ("grip_cur_dia", "=2*(hinge_r + finger_len*sin(grip_deg))", "mm", "CALC",
     "현재 개구 직경 (손가락 끝 중심 원 기준)"),
]

COLORS = {
    "hull": (0.75, 0.75, 0.78),
    "bracket": (0.30, 0.30, 0.32),
    "joint": (0.95, 0.55, 0.10),
    "link": (0.15, 0.45, 0.85),
    "gripper": (0.95, 0.85, 0.20),
    "finger": (0.85, 0.25, 0.25),
}


def P(alias):
    return "Params." + alias


def clamp(alias):
    return "max(Params.{0}_min; min(Params.{0}_max; Params.{0}_deg))".format(alias)


# ---------------------------------------------------------------------------
# 형상 생성 헬퍼
# ---------------------------------------------------------------------------
def _style(obj, color, transparency=0):
    if App.GuiUp and obj.ViewObject is not None:
        obj.ViewObject.ShapeColor = color
        obj.ViewObject.Transparency = transparency


def make_frame(doc, parent, name, axis=None, angle_expr=None, base_exprs=None):
    """관절 좌표계 역할을 하는 App::Part. 하위 객체는 이 좌표계 기준으로 배치된다."""
    part = doc.addObject("App::Part", name)
    if parent is not None:
        parent.addObject(part)
    if axis is not None:
        part.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(*axis), 0))
    if angle_expr is not None:
        part.setExpression(".Placement.Rotation.Angle", angle_expr)
    for comp, expr in (base_exprs or {}).items():
        part.setExpression(".Placement.Base." + comp, expr)
    return part


def make_box(doc, parent, name, length, width, height, base, color):
    obj = doc.addObject("Part::Box", name)
    parent.addObject(obj)
    obj.setExpression("Length", length)
    obj.setExpression("Width", width)
    obj.setExpression("Height", height)
    for comp, expr in zip("xyz", base):
        obj.setExpression(".Placement.Base." + comp, expr)
    _style(obj, color)
    return obj


def make_cyl(doc, parent, name, radius, height, base, axis, angle, color, transparency=0):
    obj = doc.addObject("Part::Cylinder", name)
    if parent is not None:
        parent.addObject(obj)
    obj.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(*axis), angle))
    obj.setExpression("Radius", radius)
    obj.setExpression("Height", height)
    for comp, expr in zip("xyz", base):
        obj.setExpression(".Placement.Base." + comp, expr)
    _style(obj, color, transparency)
    return obj


# ---------------------------------------------------------------------------
# 모델 생성
# ---------------------------------------------------------------------------
def make_params(doc):
    ss = doc.addObject("Spreadsheet::Sheet", "Params")
    for col, title in zip("ABCDE", ("alias", "value", "unit", "status", "description")):
        ss.set(col + "1", title)
    for row, (alias, value, unit, status, desc) in enumerate(PARAMS + CALCS, start=2):
        ss.set("A%d" % row, alias)
        ss.set("B%d" % row, str(value))
        ss.setAlias("B%d" % row, alias)
        ss.set("C%d" % row, unit)
        ss.set("D%d" % row, status)
        ss.set("E%d" % row, desc)
    return ss


def build(doc):
    make_params(doc)

    # ROV 본체 (참조 형상): Z축 원통을 Y축으로 90° 회전 -> X축 방향, 중심 원점
    make_cyl(doc, None, "ROV_Hull", P("hull_d") + " / 2", P("hull_len"),
             ("-" + P("hull_len") + " / 2", "0", "0"), (0, 1, 0), 90,
             COLORS["hull"], transparency=60)

    # 장착 좌표계: 본체 최하단(-Z) 접선 위치
    arm = make_frame(doc, None, "Arm_Assembly",
                     base_exprs={"x": P("mount_x"), "z": "-" + P("hull_d") + " / 2"})
    make_box(doc, arm, "Base_Bracket", P("bracket_lx"), P("bracket_ly"), P("bracket_h"),
             ("-" + P("bracket_lx") + " / 2", "-" + P("bracket_ly") + " / 2", "-" + P("bracket_h")),
             COLORS["bracket"])

    # J1 Base Yaw: Z축 회전
    j1 = make_frame(doc, arm, "J1_BaseYaw", axis=(0, 0, 1), angle_expr=clamp("j1"),
                    base_exprs={"z": "-" + P("bracket_h")})
    make_cyl(doc, j1, "J1_Rotor", P("j1_r"), P("j1_h"),
             ("0", "0", "-" + P("j1_h")), (0, 0, 1), 0, COLORS["joint"])
    # J2 요크: 허브 양옆 판 2장 (J1 회전부에 고정)
    plates = []
    for side, y_expr in (("L", P("hub_w") + " / 2"),
                         ("R", "-" + P("hub_w") + " / 2 - " + P("yoke_t"))):
        plates.append(make_box(doc, j1, "J1_Yoke_Plate" + side,
                               "2 * " + P("hub_r"), P("yoke_t"), P("j2_drop") + " + " + P("hub_r"),
                               ("-" + P("hub_r"), y_expr,
                                "-(" + P("j1_h") + " + " + P("j2_drop") + " + " + P("hub_r") + ")"),
                               COLORS["joint"]))
    yoke = doc.addObject("Part::MultiFuse", "J1_Yoke")
    j1.addObject(yoke)
    yoke.Shapes = plates
    for p in plates:
        if App.GuiUp:
            p.ViewObject.Visibility = False
    _style(yoke, COLORS["joint"])

    # J2 Shoulder Pitch: 기본 자세에서 Y축 회전. +각도 = 링크가 아래(-Z)로
    j2 = make_frame(doc, j1, "J2_ShoulderPitch", axis=(0, 1, 0), angle_expr=clamp("j2"),
                    base_exprs={"z": "-(" + P("j1_h") + " + " + P("j2_drop") + ")"})
    make_cyl(doc, j2, "J2_Hub", P("hub_r"), P("hub_w"),
             ("0", "-" + P("hub_w") + " / 2", "0"), (1, 0, 0), -90, COLORS["joint"])
    make_box(doc, j2, "Link1", P("link1_len"), P("link_w"), P("link_t"),
             ("0", "-" + P("link_w") + " / 2", "-" + P("link_t") + " / 2"), COLORS["link"])

    # J3 Elbow Pitch: J2와 평행한 축
    j3 = make_frame(doc, j2, "J3_ElbowPitch", axis=(0, 1, 0), angle_expr=clamp("j3"),
                    base_exprs={"x": P("link1_len")})
    make_cyl(doc, j3, "J3_Hub", P("hub_r"), P("hub_w"),
             ("0", "-" + P("hub_w") + " / 2", "0"), (1, 0, 0), -90, COLORS["joint"])
    make_box(doc, j3, "Link2", P("link2_len"), P("link_w"), P("link_t"),
             ("0", "-" + P("link_w") + " / 2", "-" + P("link_t") + " / 2"), COLORS["link"])

    # 교체형 고정 각도 브래킷 (관절 아님: gb_angle은 고정값)
    gm = make_frame(doc, j3, "Gripper_Mount", axis=(0, 1, 0), angle_expr=P("gb_angle"),
                    base_exprs={"x": P("link2_len")})
    make_box(doc, gm, "Gripper_Bracket", P("gb_len"), P("link_w"), P("link_t"),
             ("0", "-" + P("link_w") + " / 2", "-" + P("link_t") + " / 2"), COLORS["bracket"])

    # J4 3지 그리퍼: 그리퍼 접근 방향 = 로컬 +X
    grip = make_frame(doc, gm, "J4_Gripper", base_exprs={"x": P("gb_len")})
    make_cyl(doc, grip, "Gripper_Palm", P("palm_r"), P("palm_h"),
             ("0", "0", "0"), (0, 1, 0), 90, COLORS["gripper"])
    for k in range(3):
        n = k + 1
        fr = make_frame(doc, grip, "Finger_%d" % n, axis=(1, 0, 0), angle_expr=str(120 * k))
        # 세 손가락 힌지 모두 같은 입력(Params.grip)을 참조 -> 동시 개폐
        hinge = make_frame(doc, fr, "Finger_%d_Hinge" % n, axis=(0, 1, 0),
                           angle_expr="-(" + clamp("grip") + ")",
                           base_exprs={"x": P("palm_h"), "z": P("hinge_r")})
        make_box(doc, hinge, "Finger_%d_Body" % n, P("finger_len"), P("finger_w"), P("finger_t"),
                 ("0", "-" + P("finger_w") + " / 2", "-" + P("finger_t") + " / 2"),
                 COLORS["finger"])

    doc.recompute()
    return doc


# ---------------------------------------------------------------------------
# 자세 변경 / 검증
# ---------------------------------------------------------------------------
def set_pose(doc, q1=None, q2=None, q3=None, grip=None):
    ss = doc.getObject("Params")
    for alias, val in (("j1_deg", q1), ("j2_deg", q2), ("j3_deg", q3), ("grip_deg", grip)):
        if val is not None:
            ss.set(alias, str(val))
    doc.recompute()


def global_shape(obj):
    s = obj.Shape.copy()
    s.Placement = obj.getGlobalPlacement()
    return s


def tcp(doc):
    """그리퍼 TCP: 팜 하면에서 손가락 길이만큼 접근축(+X) 방향 점, 접근축 방향 벡터."""
    ss = doc.getObject("Params")
    gp = doc.getObject("J4_Gripper").getGlobalPlacement()
    point = gp.multVec(App.Vector(ss.palm_h + ss.finger_len, 0, 0))
    axis = gp.Rotation.multVec(App.Vector(1, 0, 0))
    return point, axis


MOVING = ["J1_Rotor", "J1_Yoke", "J2_Hub", "Link1", "J3_Hub", "Link2", "Gripper_Bracket",
          "Gripper_Palm", "Finger_1_Body", "Finger_2_Body", "Finger_3_Body"]
DISTAL = ["J3_Hub", "Link2", "Gripper_Bracket", "Gripper_Palm",
          "Finger_1_Body", "Finger_2_Body", "Finger_3_Body"]
GRIPPER = ["Gripper_Bracket", "Gripper_Palm", "Finger_1_Body", "Finger_2_Body", "Finger_3_Body"]


def collision_pairs():
    pairs = [("ROV_Hull", m) for m in MOVING]
    pairs += [(a, b) for a in DISTAL for b in ("Base_Bracket", "J1_Rotor", "J1_Yoke")]
    pairs += [(a, b) for a in GRIPPER for b in ("J2_Hub", "Link1")]
    pairs += [("Finger_1_Body", "Finger_2_Body"), ("Finger_2_Body", "Finger_3_Body"),
              ("Finger_1_Body", "Finger_3_Body")]
    return pairs


def check_collisions(doc, q1s, q2s, q3s, grips, tol=1e-3):
    """관절각 격자 샘플링 후 부품 쌍의 최소거리 계산. 인접 관절 부품(설계상 접촉)은 제외."""
    ss = doc.getObject("Params")
    saved = (ss.j1_deg, ss.j2_deg, ss.j3_deg, ss.grip_deg)
    pairs = collision_pairs()
    min_dist = {p: (1e9, None) for p in pairs}
    hits = {}
    for q1 in q1s:
        for q2 in q2s:
            for q3 in q3s:
                for g in grips:
                    set_pose(doc, q1, q2, q3, g)
                    shapes = {}
                    for a, b in pairs:
                        for n in (a, b):
                            if n not in shapes:
                                shapes[n] = global_shape(doc.getObject(n))
                        d = shapes[a].distToShape(shapes[b])[0]
                        if d < min_dist[(a, b)][0]:
                            min_dist[(a, b)] = (d, (q1, q2, q3, g))
                        if d <= tol:
                            hits.setdefault((a, b), []).append((q1, q2, q3, g))
    set_pose(doc, *saved)
    return min_dist, hits


def report(doc):
    print("=== 기본 자세 TCP ===")
    p, a = tcp(doc)
    print("TCP", p, "approach axis", a)

    print("=== 수직 하향 접근 자세 (q2 + q3 + gb_angle = 90) ===")
    for q2 in range(0, 91, 15):
        set_pose(doc, 0, q2, 90 - q2)
        p, a = tcp(doc)
        print("q2=%3d q3=%3d  TCP=(%.1f, %.1f, %.1f)  axis=(%.2f, %.2f, %.2f)"
              % (q2, 90 - q2, p.x, p.y, p.z, a.x, a.y, a.z))

    hull = global_shape(doc.getObject("ROV_Hull"))
    brk = global_shape(doc.getObject("Base_Bracket"))
    print("=== 장착부 ===")
    print("Hull-Base_Bracket dist %.3f, common vol %.3f"
          % (hull.distToShape(brk)[0], hull.common(brk).Volume))

    print("=== 충돌 샘플링 ===")
    q1s = [-90, 0, 90]
    q2s = list(range(0, 91, 10))
    q3s = list(range(0, 136, 15))
    grips = [-15, 26]
    print("samples q1=%s q2=%s q3=%s grip=%s" % (q1s, q2s, q3s, grips))
    min_dist, hits = check_collisions(doc, q1s, q2s, q3s, grips)
    for (a, b), (d, pose) in sorted(min_dist.items(), key=lambda kv: kv[1][0]):
        n = len(hits.get((a, b), []))
        print("%-16s vs %-16s min %.2f mm at %s  contacts %d" % (a, b, d, pose, n))
    for (a, b), poses in hits.items():
        print("CONTACT %s vs %s: %s%s" % (a, b, poses[:8], " ..." if len(poses) > 8 else ""))


def show(doc):
    if not App.GuiUp:
        return
    import FreeCADGui as Gui
    Gui.ActiveDocument = Gui.getDocument(doc.Name)
    view = Gui.ActiveDocument.ActiveView
    view.viewIsometric()
    view.fitAll()


def main(run_report=True):
    if DOC_NAME in App.listDocuments():
        App.closeDocument(DOC_NAME)
    doc = App.newDocument(DOC_NAME)
    build(doc)
    if run_report:
        report(doc)
    set_pose(doc, 0, 30, 60, 26)
    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    doc.saveAs(OUTPUT_PATH)
    show(doc)
    print("saved:", OUTPUT_PATH)
    return doc


if __name__ == "__main__":
    # 충돌 샘플링은 수 분 걸리므로 GUI에서는 생략 (FreeCADCmd 실행 시에만 수행)
    main(run_report=not App.GuiUp)
