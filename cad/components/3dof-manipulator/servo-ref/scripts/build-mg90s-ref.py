# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — PRD-03 MG90S 참조 모델 생성 스크립트 (FreeCAD 1.1)

하는 일
  1) arm-std.FCStd 의 Servo 시트에 PRD-03 행을 '추가'한다 (기존 행의 값·alias·상태는 건드리지 않고,
     값이 없던 TBD 행 6개의 '설명' 열에 안내 문구만 덧붙인다).
  2) servo-ref/mg90s-ref.FCStd 를 새로 만든다.
       Params        로컬 시트 (공통 참조 srv_* + 모듈 고유 ref_* + 검사 chk_*)
       Servo_Body    실제 서보의 참조 형상 (출력용 아님)
       Servo_Keepout 하우징 간섭 검토용 포락 형상 (기본 숨김)

원칙
  - mg90s-ref.FCStd 가 이미 있거나, Servo 시트에 추가할 alias 가 하나라도 있으면 아무것도 바꾸지 않고 중단한다.
  - 도면에서 확인된 값만 GIVEN. 나머지 형상 치수는 전부 ASSUMED(임시값, 실측 전)이며 실측값으로 교체해야 한다.
  - 출력 스플라인은 규격을 모르므로 '외접 원통'으로만 표현한다 (톱니 없음).

좌표계: 원점 = 출력축 중심선 ∩ 장착 플랜지 윗면, +Z = 출력축 방향, +X = 케이블 출구 방향, Y = Z × X
"""
import os

import FreeCAD as App
import Part
import Sketcher

try:
    _SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _SCRIPT_DIR = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\servo-ref\scripts"
REF_DIR = os.path.normpath(os.path.join(_SCRIPT_DIR, ".."))
REF_PATH = os.path.join(REF_DIR, "mg90s-ref.FCStd")
STD_PATH = os.path.normpath(os.path.join(REF_DIR, "..", "common", "arm-std.FCStd"))
STD_DOC = "arm_std"
REF_DOC = "mg90s_ref"

STATUS_COLOR = {
    "GIVEN": (0.80, 0.88, 1.00),
    "MEASURED": (0.80, 1.00, 0.80),
    "CALC": (0.88, 0.88, 0.88),
    "ASSUMED": (1.00, 0.95, 0.65),
    "TBD": (1.00, 0.78, 0.78),
}
SECTION_COLOR = (0.30, 0.35, 0.45)
HEADER = ("이름", "값", "단위", "상태", "출처", "설명")
SRC = "PRD-03 임시값 (실측 전)"

# ---------------------------------------------------------------------------
# arm_std#Servo 에 추가할 행   (alias, value, unit, status, source, desc)  value=None → TBD(값·alias 없음)
# ---------------------------------------------------------------------------
SERVO_NEW = [
    ("#", "PRD-03 추가 — MG90S 참조 형상 (전부 ASSUMED: 실측 후 값과 상태 교체)"),
    ("srv_body_h", "=22.5 mm", "mm", "ASSUMED", SRC, "S-01 몸통 높이: 몸통 바닥 ~ 몸통 윗면 (기어 타워 제외)"),
    ("srv_fl_t", "=2.5 mm", "mm", "ASSUMED", SRC, "S-02 장착 플랜지 두께"),
    ("srv_fl_w", "=12.5 mm", "mm", "ASSUMED", SRC, "S-02 플랜지 폭 (Y)"),
    ("srv_fl_z0", "=16.5 mm", "mm", "ASSUMED", SRC, "S-03 몸통 바닥 ~ 플랜지 윗면 높이"),
    ("srv_fl_cx_off", "=0 mm", "mm", "ASSUMED", SRC, "S-03 플랜지 중심의 X 위치 (몸통 중심 기준 오프셋)"),
    ("srv_ax_x", "=6 mm", "mm", "ASSUMED", SRC, "S-04 출력축 중심: 몸통 기어 쪽 끝면에서 X 거리 (케이블 반대쪽 끝)"),
    ("srv_ax_y", "=0 mm", "mm", "ASSUMED", SRC, "S-04 출력축 중심의 폭 방향(Y) 오프셋 (몸통 중심선 기준)"),
    ("srv_tower_d", "=11.5 mm", "mm", "ASSUMED", SRC, "S-05 기어 타워 지름"),
    ("srv_tower_h", "=4 mm", "mm", "ASSUMED", SRC, "S-05 기어 타워 높이"),
    ("srv_boss_d", "=5.5 mm", "mm", "ASSUMED", SRC, "S-06 출력축 보스 지름"),
    ("srv_boss_h", "=1.5 mm", "mm", "ASSUMED", SRC, "S-06 출력축 보스 높이"),
    ("srv_spl_od_env", "=4.8 mm", "mm", "ASSUMED", SRC, "S-07 스플라인 외접 지름 (규격 미확정 — 톱니 없는 외접 원통)"),
    ("srv_spl_h", "=4.9 mm", "mm", "ASSUMED", SRC, "S-07 스플라인 돌출 길이 (보스 윗면 ~ 축 끝)"),
    ("srv_hole_d", "=2 mm", "mm", "ASSUMED", SRC, "S-08 장착 구멍 지름 (구멍 2개 고정)"),
    ("srv_hole_pitch", "=27.8 mm", "mm", "ASSUMED", SRC, "S-09 장착 구멍 중심 간격 (플랜지 중심 대칭)"),
    ("srv_cab_z", "=4 mm", "mm", "ASSUMED", SRC, "S-10 케이블 출구 중심 높이 (몸통 바닥 기준, +X 끝면)"),
    ("srv_cab_y", "=0 mm", "mm", "ASSUMED", SRC, "S-10 케이블 출구 폭 방향 위치 (몸통 중심선 기준)"),
    ("srv_cab_w", "=5 mm", "mm", "ASSUMED", SRC, "S-10 케이블 외형 폭 (Y)"),
    ("srv_cab_t", "=2 mm", "mm", "ASSUMED", SRC, "S-10 케이블 외형 두께 (Z)"),
    ("srv_keep_clr", "=0.5 mm", "mm", "ASSUMED", SRC, "Keepout 여유 (하우징 설계용)"),
    ("케이블 최소 굽힘 반경", None, "mm", "TBD", "S-11 실측", "Keepout에 반영하지 않음"),
    ("스플라인 잇수·피치·혼 나사", None, "-", "TBD", "S-13 / PRD-05", "단순화 외접 원통으로 대체 중"),
]
# 값이 없던 기존 TBD 행의 '설명' 열에 덧붙일 안내 (행 이름 → 문구)
OLD_TBD_NOTES = {
    "출력축 중심 위치": "→ srv_ax_x / srv_ax_y 행(ASSUMED 임시값). 실측 시 교체",
    "장착 구멍 간격": "→ srv_hole_pitch 행(ASSUMED 임시값). 실측 시 교체",
    "장착 구멍 지름": "→ srv_hole_d 행(ASSUMED 임시값). 실측 시 교체",
    "장착 탭 두께·높이": "→ srv_fl_t / srv_fl_z0 행(ASSUMED 임시값). 실측 시 교체",
    "케이블 인출 위치": "→ srv_cab_* 행(ASSUMED 임시값). 실측 시 교체",
    "출력 스플라인 규격": "→ srv_spl_od_env 는 외접 지름뿐이며 규격은 여전히 TBD",
}

# 기본값 (형상 초기 좌표용 — 실제 값은 시트가 결정한다)
V = dict(body_w=12.5, body_l=22.4, mount_l=31.8, total_h=32.9, body_h=22.5, fl_t=2.5, fl_z0=16.5, fl_w=12.5,
         ax_x=6.0, tower_d=11.5, tower_h=4.0, boss_d=5.5, boss_h=1.5, spl_od=4.8, spl_h=4.9, hole_d=2.0,
         hole_pitch=27.8, cab_z=4.0, cab_w=5.0, cab_t=2.0, keep_clr=0.5, cab_stub=5.0, keep_cab_len=15.0)

REF_ALIASES = ["srv_body_w", "srv_body_l", "srv_mount_l", "srv_total_h"] + [
    r[0] for r in SERVO_NEW if r[0] != "#" and r[1] is not None]


# ---------------------------------------------------------------------------
# 로컬 Params 행
# ---------------------------------------------------------------------------
def _ref(a):
    return "={}#Servo.{}".format(STD_DOC, a)


PARAM_ROWS = [("#", "공통 참조 — arm_std#Servo 에서 가져옴 (여기서 수정 금지, 상태는 원본 시트 참조)")]
for _a in REF_ALIASES:
    PARAM_ROWS.append((_a, _ref(_a), "mm", "CALC", "{}#Servo.{}".format(STD_DOC, _a), ""))
PARAM_ROWS += [
    ("#", "모듈 고유 — mg90s-ref 에서만 쓰는 값"),
    ("ref_cab_stub", "=5 mm", "mm", "ASSUMED", SRC, "Servo_Body 의 케이블 표시 막대 길이 (표시용)"),
    ("ref_keep_cab_len", "=15 mm", "mm", "ASSUMED", SRC, "Keepout 에 포함할 케이블 직선 길이 (굽힘 공간 아님)"),
    ("#", "파생 좌표 — 기준: 출력축 중심 ∩ 플랜지 윗면 = 원점"),
    ("ref_z_bottom", "=-srv_fl_z0", "mm", "CALC", "", "몸통 바닥 Z"),
    ("ref_z_fl_bottom", "=-srv_fl_t", "mm", "CALC", "", "플랜지 아랫면 Z"),
    ("ref_z_body_top", "=srv_body_h - srv_fl_z0", "mm", "CALC", "", "몸통 윗면 Z"),
    ("ref_z_tower_top", "=ref_z_body_top + srv_tower_h", "mm", "CALC", "", "기어 타워 윗면 Z"),
    ("ref_z_boss_top", "=ref_z_tower_top + srv_boss_h", "mm", "CALC", "", "출력축 보스 윗면 Z"),
    ("ref_z_tip", "=ref_z_boss_top + srv_spl_h", "mm", "CALC", "", "스플라인 끝 Z"),
    ("ref_x0", "=-srv_ax_x", "mm", "CALC", "", "몸통 기어 쪽 끝면 X"),
    ("ref_x_end", "=srv_body_l - srv_ax_x", "mm", "CALC", "", "몸통 케이블 쪽 끝면 X"),
    ("ref_body_yc", "=-srv_ax_y", "mm", "CALC", "", "몸통 중심선의 Y (축 좌표계 기준)"),
    ("ref_fl_cx", "=(ref_x0 + ref_x_end) / 2 + srv_fl_cx_off", "mm", "CALC", "", "플랜지 중심 X"),
    ("ref_fl_x0", "=ref_fl_cx - srv_mount_l / 2", "mm", "CALC", "", "플랜지 기어 쪽 끝 X"),
    ("ref_hole_x1", "=ref_fl_cx - srv_hole_pitch / 2", "mm", "CALC", "", "장착 구멍 1 X"),
    ("ref_hole_x2", "=ref_fl_cx + srv_hole_pitch / 2", "mm", "CALC", "", "장착 구멍 2 X"),
    ("ref_cab_zc", "=ref_z_bottom + srv_cab_z", "mm", "CALC", "", "케이블 출구 중심 Z"),
    ("ref_cab_yc", "=ref_body_yc + srv_cab_y", "mm", "CALC", "", "케이블 출구 중심 Y"),
    ("#", "검사 — 음수면 위반 (임시값 모델은 참고용)"),
    ("chk_total_h", "=0.5 mm - abs(srv_total_h - (ref_z_tip - ref_z_bottom))", "mm", "CALC", "",
     "모델 전체 높이(바닥~스플라인 끝)가 srv_total_h 와 0.5 mm 이내인가"),
    ("chk_fl_covers_body", "=srv_mount_l - srv_body_l", "mm", "CALC", "", "플랜지가 몸통보다 길어야 함"),
    ("chk_hole_edge", "=(srv_mount_l - srv_hole_pitch) / 2 - srv_hole_d / 2", "mm", "CALC", "",
     "구멍 가장자리 ~ 플랜지 끝 여유"),
    ("chk_hole_off_body", "=min(ref_x0 - ref_hole_x1; ref_hole_x2 - ref_x_end) - srv_hole_d / 2", "mm", "CALC", "",
     "구멍이 몸통과 겹치지 않는 여유"),
    ("chk_tower_in_body", "=min(min(srv_ax_x; srv_body_l - srv_ax_x); srv_body_w / 2 - abs(srv_ax_y)) - srv_tower_d / 2",
     "mm", "CALC", "", "기어 타워가 몸통 윗면 안에 들어오는 여유"),
    ("chk_cab_in_end", "=min(min(srv_cab_z - srv_cab_t / 2; srv_body_h - srv_cab_z - srv_cab_t / 2);"
                       " srv_body_w / 2 - abs(srv_cab_y) - srv_cab_w / 2)", "mm", "CALC", "",
     "케이블 출구가 +X 끝면 안에 들어오는 여유"),
    ("chk_boss_in_tower", "=srv_tower_d - srv_boss_d", "mm", "CALC", "", "출력축 보스가 타워보다 작아야 함"),
]


# ---------------------------------------------------------------------------
# Spreadsheet 도우미
# ---------------------------------------------------------------------------
def _style_row(sheet, r, status):
    for col in "BD":
        sheet.setBackground("{}{}".format(col, r), STATUS_COLOR[status])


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
            name, value, unit, status, source, desc = row
            sheet.set("A{}".format(r), "'" + name)
            if value is not None:
                sheet.set("B{}".format(r), value)
                sheet.setAlias("B{}".format(r), name)
            sheet.set("C{}".format(r), "'" + unit)
            sheet.set("D{}".format(r), "'" + status)
            sheet.set("E{}".format(r), "'" + source)
            sheet.set("F{}".format(r), "'" + desc)
            _style_row(sheet, r, status)
        r += 1
    return r


def _last_row(sheet):
    rows = [int(c[1:]) for c in sheet.getUsedCells() if c.startswith("A")]
    return max(rows)


def extend_servo_sheet(std):
    sh = std.Servo
    existing = [r[0] for r in SERVO_NEW if r[0] != "#" and r[1] is not None and sh.getCellFromAlias(r[0])]
    if existing:
        raise RuntimeError("Servo 시트에 이미 있는 alias 가 있어 중단합니다: " + ", ".join(existing))
    for c in sh.getUsedCells():  # 기존 TBD 행: 설명 열에 안내 문구만 덧붙임
        if c.startswith("A"):
            label = sh.getContents(c).lstrip("'")
            if label in OLD_TBD_NOTES:
                f = "F" + c[1:]
                sh.set(f, "'" + sh.getContents(f).lstrip("'") + ("  " if sh.getContents(f) else "") + OLD_TBD_NOTES[label])
    _write_rows(sh, SERVO_NEW, _last_row(sh) + 1)
    std.recompute()


def fill_params(sheet, rows):
    for col, text in zip("ABCDEF", HEADER):
        sheet.set(col + "1", "'" + text)
        sheet.setStyle(col + "1", "bold")
    _write_rows(sheet, rows, 2)
    for col, width in zip("ABCDEF", (190, 110, 60, 80, 300, 380)):
        sheet.setColumnWidth(col, width)


# ---------------------------------------------------------------------------
# 스케치 도우미 — 모든 치수 구속은 Params alias 표현식으로 연결
# ---------------------------------------------------------------------------
def _plane(body, support, name, offset_expr, offset_num):
    dp = body.newObject("PartDesign::Plane", name)
    dp.AttachmentSupport = [(support, "")]
    dp.MapMode = "FlatFace"
    dp.AttachmentOffset = App.Placement(App.Vector(0, 0, offset_num), App.Rotation())
    if offset_expr:
        dp.setExpression("AttachmentOffset.Base.z", offset_expr)
    return dp


def _sketch(body, plane, name):
    sk = body.newObject("Sketcher::SketchObject", name)
    sk.AttachmentSupport = [(plane, "")]
    sk.MapMode = "FlatFace"
    return sk


def _dim(sk, kind, args, value, label, expr):
    i = sk.addConstraint(Sketcher.Constraint(kind, *args, value))
    sk.renameConstraint(i, label)
    sk.setExpression("Constraints." + label, expr)


def rect(sk, pre, x0, xl, y0, yl):
    """x0/xl/y0/yl = (표현식, 초기 수치). 스케치 좌표계 기준 직사각형."""
    X0, XL, Y0, YL = x0[1], xl[1], y0[1], yl[1]
    pts = [App.Vector(X0, Y0, 0), App.Vector(X0 + XL, Y0, 0), App.Vector(X0 + XL, Y0 + YL, 0), App.Vector(X0, Y0 + YL, 0)]
    for k in range(4):
        sk.addGeometry(Part.LineSegment(pts[k], pts[(k + 1) % 4]), False)
    for k in range(4):
        sk.addConstraint(Sketcher.Constraint("Coincident", k, 2, (k + 1) % 4, 1))
    sk.addConstraint(Sketcher.Constraint("Horizontal", 0))
    sk.addConstraint(Sketcher.Constraint("Horizontal", 2))
    sk.addConstraint(Sketcher.Constraint("Vertical", 1))
    sk.addConstraint(Sketcher.Constraint("Vertical", 3))
    _dim(sk, "DistanceX", (-1, 1, 0, 1), X0, pre + "_x0", x0[0])
    _dim(sk, "DistanceX", (0, 1, 0, 2), XL, pre + "_len", xl[0])
    _dim(sk, "DistanceY", (-1, 1, 0, 1), Y0, pre + "_y0", y0[0])
    _dim(sk, "DistanceY", (1, 1, 1, 2), YL, pre + "_wid", yl[0])


def circle(sk, pre, cx, cy, d):
    """cx/cy = (표현식 또는 None=원점 일치, 수치), d = (표현식, 수치)."""
    i = sk.addGeometry(Part.Circle(App.Vector(cx[1], cy[1], 0), App.Vector(0, 0, 1), d[1] / 2.0), False)
    if cx[0] is None and cy[0] is None:
        sk.addConstraint(Sketcher.Constraint("Coincident", i, 3, -1, 1))
    else:
        _dim(sk, "DistanceX", (-1, 1, i, 3), cx[1], pre + "_x", cx[0])
        _dim(sk, "DistanceY", (-1, 1, i, 3), cy[1], pre + "_y", cy[0])
    sk.addConstraint(Sketcher.Constraint("Diameter", i, d[1]))
    sk.renameConstraint(sk.ConstraintCount - 1, pre + "_d")
    sk.setExpression("Constraints." + pre + "_d", d[0])


def pad(body, sk, name, length_expr):
    p = body.newObject("PartDesign::Pad", name)
    p.Profile = sk
    p.setExpression("Length", length_expr)
    sk.Visibility = False
    return p


def _planes(body):
    f = {x.Role: x for x in body.Origin.OriginFeatures}
    return f["XY_Plane"], f["YZ_Plane"]


# ---------------------------------------------------------------------------
# Servo_Body
# ---------------------------------------------------------------------------
def build_servo_body(doc):
    b = doc.addObject("PartDesign::Body", "Servo_Body")
    b.Label = "Servo_Body"
    xy, yz = _planes(b)
    ax, bt = V["ax_x"], -V["fl_z0"]
    x_end = V["body_l"] - ax
    z_body_top = V["body_h"] - V["fl_z0"]
    z_tower_top = z_body_top + V["tower_h"]
    z_boss_top = z_tower_top + V["boss_h"]
    fl_cx = (-ax + x_end) / 2

    d_bot = _plane(b, xy, "Datum_BodyBottom", "Params.ref_z_bottom", bt)
    d_flb = _plane(b, xy, "Datum_FlangeBottom", "Params.ref_z_fl_bottom", -V["fl_t"])
    d_bt = _plane(b, xy, "Datum_BodyTop", "Params.ref_z_body_top", z_body_top)
    d_tt = _plane(b, xy, "Datum_TowerTop", "Params.ref_z_tower_top", z_tower_top)
    d_bst = _plane(b, xy, "Datum_BossTop", "Params.ref_z_boss_top", z_boss_top)
    _plane(b, xy, "Datum_ShaftTip", "Params.ref_z_tip", z_boss_top + V["spl_h"])
    d_cab = _plane(b, yz, "Datum_CableFace", "Params.ref_x_end", x_end)  # YZ 평면의 법선 = +X

    # 1) 몸통
    sk = _sketch(b, d_bot, "Body_Sketch")
    rect(sk, "body", ("Params.ref_x0", -ax), ("Params.srv_body_l", V["body_l"]),
         ("Params.ref_body_yc - Params.srv_body_w / 2", -V["body_w"] / 2), ("Params.srv_body_w", V["body_w"]))
    pad(b, sk, "Body_Pad", "Params.srv_body_h")
    # 2) 장착 플랜지
    sk = _sketch(b, d_flb, "Flange_Sketch")
    rect(sk, "fl", ("Params.ref_fl_x0", fl_cx - V["mount_l"] / 2), ("Params.srv_mount_l", V["mount_l"]),
         ("Params.ref_body_yc - Params.srv_fl_w / 2", -V["fl_w"] / 2), ("Params.srv_fl_w", V["fl_w"]))
    pad(b, sk, "Flange_Pad", "Params.srv_fl_t")
    # 3) 장착 구멍 2개 (플랜지 관통)
    sk = _sketch(b, xy, "MountHole_Sketch")
    circle(sk, "h1", ("Params.ref_hole_x1", fl_cx - V["hole_pitch"] / 2), ("Params.ref_body_yc", 0.0),
           ("Params.srv_hole_d", V["hole_d"]))
    circle(sk, "h2", ("Params.ref_hole_x2", fl_cx + V["hole_pitch"] / 2), ("Params.ref_body_yc", 0.0),
           ("Params.srv_hole_d", V["hole_d"]))
    pk = b.newObject("PartDesign::Pocket", "MountHole_Pocket")
    pk.Profile = sk
    pk.Type = "ThroughAll"
    sk.Visibility = False
    # 4) 기어 타워 / 출력축 보스 / 스플라인 외접 원통 (모두 출력축 중심 = 원점)
    for sname, pname, plane, dia, h in (
            ("Tower_Sketch", "Tower_Pad", d_bt, ("Params.srv_tower_d", V["tower_d"]), "Params.srv_tower_h"),
            ("Boss_Sketch", "Boss_Pad", d_tt, ("Params.srv_boss_d", V["boss_d"]), "Params.srv_boss_h"),
            ("SplineEnv_Sketch", "SplineEnv_Pad", d_bst, ("Params.srv_spl_od_env", V["spl_od"]), "Params.srv_spl_h")):
        sk = _sketch(b, plane, sname)
        circle(sk, "c", (None, 0.0), (None, 0.0), dia)
        pad(b, sk, pname, h)
    # 5) 케이블 출구 표시 막대 (+X 끝면에서 밖으로)
    sk = _sketch(b, d_cab, "Cable_Sketch")
    rect(sk, "cab", ("Params.ref_cab_yc - Params.srv_cab_w / 2", -V["cab_w"] / 2), ("Params.srv_cab_w", V["cab_w"]),
         ("Params.ref_cab_zc - Params.srv_cab_t / 2", bt + V["cab_z"] - V["cab_t"] / 2), ("Params.srv_cab_t", V["cab_t"]))
    pad(b, sk, "Cable_Pad", "Params.ref_cab_stub")
    b.Tip = b.Group[-1]
    return b


# ---------------------------------------------------------------------------
# Servo_Keepout — 서보 외형 + 여유(srv_keep_clr) + 케이블 직선 구간
# ---------------------------------------------------------------------------
def build_keepout(doc):
    b = doc.addObject("PartDesign::Body", "Servo_Keepout")
    b.Label = "Servo_Keepout"
    xy, yz = _planes(b)
    c = V["keep_clr"]
    ax = V["ax_x"]
    x_end = V["body_l"] - ax
    z_bot = -V["fl_z0"]
    z_body_top = V["body_h"] - V["fl_z0"]
    z_tower_top = z_body_top + V["tower_h"]
    fl_cx = (-ax + x_end) / 2
    CLR = "Params.srv_keep_clr"

    k_bot = _plane(b, xy, "KDatum_Bottom", "Params.ref_z_bottom - " + CLR, z_bot - c)
    k_flb = _plane(b, xy, "KDatum_FlangeBottom", "Params.ref_z_fl_bottom - " + CLR, -V["fl_t"] - c)
    k_bt = _plane(b, xy, "KDatum_BodyTop", "Params.ref_z_body_top", z_body_top)
    k_tt = _plane(b, xy, "KDatum_TowerTop", "Params.ref_z_tower_top", z_tower_top)
    k_cab = _plane(b, yz, "KDatum_CableFace", "Params.ref_x_end", x_end)

    sk = _sketch(b, k_bot, "KBody_Sketch")
    rect(sk, "kb", ("Params.ref_x0 - " + CLR, -ax - c), ("Params.srv_body_l + 2 * " + CLR, V["body_l"] + 2 * c),
         ("Params.ref_body_yc - Params.srv_body_w / 2 - " + CLR, -V["body_w"] / 2 - c),
         ("Params.srv_body_w + 2 * " + CLR, V["body_w"] + 2 * c))
    pad(b, sk, "KBody_Pad", "Params.srv_body_h + 2 * " + CLR)
    sk = _sketch(b, k_flb, "KFlange_Sketch")
    rect(sk, "kf", ("Params.ref_fl_x0 - " + CLR, fl_cx - V["mount_l"] / 2 - c),
         ("Params.srv_mount_l + 2 * " + CLR, V["mount_l"] + 2 * c),
         ("Params.ref_body_yc - Params.srv_fl_w / 2 - " + CLR, -V["fl_w"] / 2 - c),
         ("Params.srv_fl_w + 2 * " + CLR, V["fl_w"] + 2 * c))
    pad(b, sk, "KFlange_Pad", "Params.srv_fl_t + 2 * " + CLR)
    sk = _sketch(b, k_bt, "KTower_Sketch")
    circle(sk, "kt", (None, 0.0), (None, 0.0), ("Params.srv_tower_d + 2 * " + CLR, V["tower_d"] + 2 * c))
    pad(b, sk, "KTower_Pad", "Params.srv_tower_h + " + CLR)
    sk = _sketch(b, k_tt, "KShaft_Sketch")
    circle(sk, "ks", (None, 0.0), (None, 0.0),
           ("max(Params.srv_boss_d; Params.srv_spl_od_env) + 2 * " + CLR, max(V["boss_d"], V["spl_od"]) + 2 * c))
    pad(b, sk, "KShaft_Pad", "Params.srv_boss_h + Params.srv_spl_h + " + CLR)
    sk = _sketch(b, k_cab, "KCable_Sketch")
    rect(sk, "kc", ("Params.ref_cab_yc - Params.srv_cab_w / 2 - " + CLR, -V["cab_w"] / 2 - c),
         ("Params.srv_cab_w + 2 * " + CLR, V["cab_w"] + 2 * c),
         ("Params.ref_cab_zc - Params.srv_cab_t / 2 - " + CLR, z_bot + V["cab_z"] - V["cab_t"] / 2 - c),
         ("Params.srv_cab_t + 2 * " + CLR, V["cab_t"] + 2 * c))
    pad(b, sk, "KCable_Pad", "Params.ref_keep_cab_len")
    b.Tip = b.Group[-1]
    return b


# ---------------------------------------------------------------------------
def main():
    if os.path.exists(REF_PATH):
        raise RuntimeError("기존 파일이 있어 중단합니다 (덮어쓰기 금지): " + REF_PATH)
    if REF_DOC in App.listDocuments():
        raise RuntimeError("같은 이름의 문서가 열려 있어 중단합니다: " + REF_DOC)
    if not os.path.exists(STD_PATH):
        raise RuntimeError("arm-std.FCStd 를 찾을 수 없습니다: " + STD_PATH)
    std = App.getDocument(STD_DOC) if STD_DOC in App.listDocuments() else App.openDocument(STD_PATH)
    extend_servo_sheet(std)
    std.save()  # 문서 간 참조 전에 새 행이 저장되어 있어야 한다

    if not os.path.isdir(REF_DIR):
        os.makedirs(REF_DIR)
    ref = App.newDocument(REF_DOC)
    ref.Label = "mg90s-ref"
    ref.saveAs(REF_PATH)  # 참조하는 쪽도 먼저 저장
    fill_params(ref.addObject("Spreadsheet::Sheet", "Params"), PARAM_ROWS)
    ref.recompute()
    body = build_servo_body(ref)
    keep = build_keepout(ref)
    ref.recompute()

    if App.GuiUp:
        import FreeCADGui as Gui
        for o in ref.Objects:
            if o.TypeId in ("PartDesign::Plane", "Sketcher::SketchObject"):
                o.ViewObject.Visibility = False
        body.ViewObject.ShapeColor = (0.45, 0.55, 0.70)
        keep.ViewObject.ShapeColor = (0.95, 0.55, 0.15)
        keep.ViewObject.Transparency = 70
        keep.ViewObject.Visibility = False  # 기본 숨김 — 필요할 때 켠다
    ref.save()
    return std, ref


if __name__ == "__main__":
    main()
