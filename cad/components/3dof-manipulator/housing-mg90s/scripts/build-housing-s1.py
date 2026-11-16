# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — PRD-04 S1: MG90S 방수 하우징 본체 (FreeCAD 1.1)

S1 범위: Params, 본체 외형, 내부 공간, 출력축 보스(오일실·베어링 시트), 참조 부품, 커플러 간섭 검사 공간, 단면 객체
         (PG9 챔버·서보 선반·뚜껑·마운팅 탭은 S2~S4)

하는 일
  1) arm-std.FCStd 에 PRD-04 행을 '추가'한다 (기존 값·alias·상태는 건드리지 않고, TBD 행의 '설명' 열에 안내만 덧붙임)
       Tolerance : tol_brg_seat, tol_seal_bore       (ASSUMED)
       Parts     : gland_af, gland_nut_t, gland_thread_len (ASSUMED — PG9 실측 대기)
  2) housing-mg90s/housing-mg90s.FCStd 를 새로 만든다.

원칙
  - housing-mg90s.FCStd 가 이미 있거나 추가할 alias 가 하나라도 있으면 아무것도 바꾸지 않고 중단한다.
  - 서보 값은 전부 ASSUMED(PRD-03). 이 하우징은 hsg_release = PROVISIONAL (출력 금지).
  - 좌표계는 PRD-03과 동일: 원점 = 출력축 중심선 ∩ 서보 플랜지 윗면, +Z = 출력 방향, +X = 케이블 방향.
"""
import os

import FreeCAD as App
import Part
import Sketcher

try:
    _SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _SCRIPT_DIR = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\housing-mg90s\scripts"
HSG_DIR = os.path.normpath(os.path.join(_SCRIPT_DIR, ".."))
HSG_PATH = os.path.join(HSG_DIR, "housing-mg90s.FCStd")
COMP_DIR = os.path.normpath(os.path.join(HSG_DIR, ".."))
STD_PATH = os.path.join(COMP_DIR, "common", "arm-std.FCStd")
REF_PATH = os.path.join(COMP_DIR, "servo-ref", "mg90s-ref.FCStd")
STD_DOC, SERVO_DOC, HSG_DOC = "arm_std", "mg90s_ref", "housing_mg90s"

STATUS_COLOR = {
    "GIVEN": (0.80, 0.88, 1.00), "MEASURED": (0.80, 1.00, 0.80), "CALC": (0.88, 0.88, 0.88),
    "ASSUMED": (1.00, 0.95, 0.65), "TBD": (1.00, 0.78, 0.78),
}
SECTION_COLOR = (0.30, 0.35, 0.45)
HEADER = ("이름", "값", "단위", "상태", "출처", "설명")

# ---------------------------------------------------------------------------
# arm_std 에 추가할 행   (alias, value, unit, status, source, desc)  value=None → TBD(값·alias 없음)
# ---------------------------------------------------------------------------
TOL_NEW = [
    ("#", "PRD-04 추가 — 시트 공차 (ASSUMED: 시편으로 보정)"),
    ("tol_brg_seat", "=0.1 mm", "mm", "ASSUMED", "PRD-04 임시값", "626ZZ 외경 시트: 직경에 더하는 값"),
    ("tol_seal_bore", "=0 mm", "mm", "ASSUMED", "PRD-04 임시값",
     "TC 오일실 외경 시트: 직경에 더하는 값 (FDM 구멍 수축으로 압입 예상 — 시편 확인 필요)"),
]
TOL_NOTES = {
    "베어링 압입 시트": "→ tol_brg_seat 행(ASSUMED 임시값). 시편 측정 후 교체",
    "오일실 압입 구멍": "→ tol_seal_bore 행(ASSUMED 임시값). 시편 측정 후 교체",
}
PARTS_NEW = [
    ("#", "PRD-04 추가 — PG9 글랜드 임시값 (ASSUMED: 실물 실측 대기)"),
    ("gland_af", "=20 mm", "mm", "ASSUMED", "PRD-04 임시값 (기억 기반, 실측 필요)", "잠금 너트 육각 대변"),
    ("gland_nut_t", "=4 mm", "mm", "ASSUMED", "PRD-04 임시값 (기억 기반, 실측 필요)", "잠금 너트 두께"),
    ("gland_thread_len", "=8 mm", "mm", "ASSUMED", "PRD-04 임시값 (기억 기반, 실측 필요)", "몸체 나사 유효 길이"),
]
PARTS_NOTES = {
    "글랜드 육각 대변": "→ gland_af 행(ASSUMED 임시값). 실측 시 교체",
    "글랜드 높이": "→ gland_nut_t / gland_thread_len 행(ASSUMED 임시값). 실측 시 교체",
}

# ---------------------------------------------------------------------------
# 기본값 (스케치 초기 좌표용 — 실제 값은 시트가 결정한다)
# ---------------------------------------------------------------------------
V = dict(cav_x0=-11.2, cav_x1=28.4, cav_w=21.0, cav_yc=0.0, wall=3.0, z_cav_bot=-17.0, z_ceil=22.0,
         z_wall_top=26.0, z_brg_top=28.0, z_web_top=30.4, z_boss_out=35.4, boss_d=25.0, brg_seat_d=19.1,
         seal_seat_d=16.0, shaft_hole_d=6.5, relief_d=12.0, brg_od=19.0, brg_id=6.0, seal_od=16.0, seal_id=6.0,
         shaft_d=6.0, coupler_d=14.0)

SERVO_REFS = ["ref_x0", "ref_fl_x0", "ref_x_end", "ref_body_yc", "ref_z_bottom", "ref_z_tower_top", "ref_z_tip"]
STD_REFS = [  # (alias, 시트, 단위)
    ("srv_keep_clr", "Servo"), ("srv_mount_l", "Servo"), ("srv_fl_w", "Servo"),
    ("shaft_d", "Parts"), ("brg_id", "Parts"), ("brg_od", "Parts"), ("brg_w", "Parts"),
    ("seal_id", "Parts"), ("seal_od", "Parts"), ("seal_w", "Parts"), ("gland_af", "Parts"),
    ("tol_brg_seat", "Tolerance"), ("tol_seal_bore", "Tolerance"), ("prt_wall_min", "Print"),
]


def _p(alias, expr, status="CALC", src="", desc="", unit="mm"):
    return (alias, expr, unit, status, src, desc)


PARAM_ROWS = [("#", "상태 — 출력 게이트 (PRD-04 §2.3)"),
              ("hsg_release", "'PROVISIONAL (ASSUMED 입력 포함 - 출력 금지)", "-", "ASSUMED", "PRD-04 §2.3",
               "서보 실측(MEASURED), PG9 실측, 시편 시험 후 사용자 승인 시 RELEASED"),
              ("#", "공통 참조 — arm_std 에서 가져옴 (여기서 수정 금지)")]
for _a, _sh in STD_REFS:
    PARAM_ROWS.append(_p(_a, "={}#{}.{}".format(STD_DOC, _sh, _a), src="{}#{}.{}".format(STD_DOC, _sh, _a)))
PARAM_ROWS.append(("#", "서보 좌표 참조 — mg90s_ref#Params (PRD-03 파생 좌표)"))
for _a in SERVO_REFS:
    PARAM_ROWS.append(_p(_a, "={}#Params.{}".format(SERVO_DOC, _a), src="{}#Params.{}".format(SERVO_DOC, _a)))
PARAM_ROWS += [
    ("#", "모듈 고유 — 하우징 임시값 (전부 ASSUMED, PRD-04 승인)"),
    _p("hsg_wall", "=3 mm", "ASSUMED", "PRD-04 Q-02", "외벽 두께 (수밀성은 시편으로 확인)"),
    _p("hsg_front_wall", "=4 mm", "ASSUMED", "MG996R 구조 참고", "앞벽 두께 (천장 ~ 보스 시작)"),
    _p("hsg_coupler_zone", "=12 mm", "ASSUMED", "PRD-04 Q-07", "서보 타워 윗면 ~ 베어링 안쪽 면 (PRD-05에서 확정)"),
    _p("hsg_cab_run", "=12 mm", "ASSUMED", "PRD-04 Q-07", "서보 케이블 출구 ~ +X 끝벽 안쪽 (글랜드 챔버 포함)"),
    _p("hsg_boss_wall", "=3 mm", "ASSUMED", "MG996R 구조 참고", "보스 둘레 벽: 보스 지름 = brg_od + 2 × 이 값"),
    _p("hsg_seal_web", "=2.4 mm", "ASSUMED", "PRD-04 S1",
       "오일실~베어링 사이 웹 (MG996R는 2 mm — 이완홈 0.5를 빼면 1.5로 prt_wall_min 1.6 미달이라 2.4로 조정)"),
    _p("hsg_relief_d", "=12 mm", "ASSUMED", "MG996R 구조 참고", "베어링 이완홈 지름 (내륜이 눌리지 않게)"),
    _p("hsg_relief_h", "=0.5 mm", "ASSUMED", "MG996R 구조 참고", "베어링 이완홈 깊이"),
    _p("hsg_shaft_hole_clr", "=0.5 mm", "ASSUMED", "MG996R 구조 참고", "웹 축 구멍 여유: 구멍 지름 = shaft_d + 이 값"),
    _p("hsg_gland_side_clr", "=0.5 mm", "ASSUMED", "PRD-04", "글랜드 너트 평면과 챔버 벽 사이 여유 (한쪽)"),
    _p("hsg_coupler_d", "=14 mm", "ASSUMED", "PRD-04 추가 요구", "Coupler_Keepout 지름 — 커플러 외경 임시값, PRD-05에서 확정"),
    _p("hsg_ref_shaft_gap", "=1.5 mm", "ASSUMED", "표시용", "참조 축 안쪽 끝 ~ 서보 스플라인 끝 간격 (축·스플라인이 커플러 안에서 마주 보는 위치)"),
    _p("hsg_min_engage", "=6 mm", "ASSUMED", "PRD-04 S1 경고용", "커플러가 Ø6 축을 물 최소 길이 (축 지름 1배, 경고 기준일 뿐 확정 아님)"),
    _p("hsg_ref_shaft_len", "=36 mm", "ASSUMED", "표시용 (실물 길이 TBD-07)", "참조 축 길이"),
    ("#", "파생 치수 — 서보 좌표와 보유 부품에서 계산"),
    _p("hsg_cav_x0", "=min(ref_x0; ref_fl_x0) - srv_keep_clr", desc="내부 공간 −X 끝 (플랜지 끝 + 여유)"),
    _p("hsg_cav_x1", "=ref_x_end + hsg_cab_run", desc="내부 공간 +X 끝"),
    _p("hsg_cav_w", "=gland_af + 2 * hsg_gland_side_clr", desc="내부 공간 폭 (글랜드 너트 대변이 정함)"),
    _p("hsg_cav_yc", "=ref_body_yc", desc="내부 공간 중심 Y (서보 몸통 중심선)"),
    _p("hsg_out_x0", "=hsg_cav_x0 - hsg_wall", desc="외형 −X 끝"),
    _p("hsg_out_x1", "=hsg_cav_x1 + hsg_wall", desc="외형 +X 끝"),
    _p("hsg_out_w", "=hsg_cav_w + 2 * hsg_wall", desc="외형 폭 (Y)"),
    _p("hsg_z_cav_bot", "=ref_z_bottom - srv_keep_clr", desc="내부 바닥 = 하우징 림 면 (Servo_Keepout 바닥)"),
    _p("hsg_z_ceil", "=ref_z_tower_top + hsg_coupler_zone", desc="내부 천장 = 베어링 안쪽 면"),
    _p("hsg_z_wall_top", "=hsg_z_ceil + hsg_front_wall", desc="앞벽 바깥면 (보스 시작)"),
    _p("hsg_z_brg_top", "=hsg_z_ceil + brg_w", desc="베어링 시트 바닥 (웹 아랫면)"),
    _p("hsg_z_web_top", "=hsg_z_brg_top + hsg_seal_web", desc="웹 윗면 = 오일실 시트 바닥"),
    _p("hsg_z_boss_out", "=hsg_z_web_top + seal_w", desc="보스 바깥 끝 (오일실 노출면)"),
    _p("hsg_boss_d", "=brg_od + 2 * hsg_boss_wall", desc="보스 외경"),
    _p("hsg_brg_seat_d", "=brg_od + tol_brg_seat", desc="626ZZ 시트 지름"),
    _p("hsg_seal_seat_d", "=seal_od + tol_seal_bore", desc="TC 오일실 시트 지름"),
    _p("hsg_shaft_hole_d", "=shaft_d + hsg_shaft_hole_clr", desc="웹 축 구멍 지름"),
    _p("hsg_z_shaft_in", "=ref_z_tip + hsg_ref_shaft_gap", desc="참조 축 안쪽 끝 Z (스플라인 끝 위)"),
    _p("hsg_shaft_engage", "=hsg_z_ceil - hsg_z_shaft_in", desc="커플러 구간 안에서 축 위에 남는 물림 길이 (천장까지)"),
    ("#", "검사 — 음수면 위반"),
    _p("chk_wall", "=hsg_wall - prt_wall_min", desc="외벽이 최소 벽 두께 이상인가"),
    _p("chk_front_wall", "=hsg_front_wall - prt_wall_min", desc="앞벽이 최소 벽 두께 이상인가"),
    _p("chk_boss_in_width", "=hsg_out_w - hsg_boss_d", desc="보스가 외형 폭 안에 들어가는 여유"),
    _p("chk_boss_margin_y", "=hsg_out_w / 2 - abs(hsg_cav_yc) - hsg_boss_d / 2",
       desc="보스(출력축 중심)가 외형 폭 안에 들어가는 Y 여유"),
    _p("chk_boss_margin_x", "=min(0 mm - hsg_out_x0; hsg_out_x1) - hsg_boss_d / 2", desc="보스가 외형 길이 안에 들어가는 X 여유"),
    _p("chk_brg_seat_wall", "=(hsg_boss_d - hsg_brg_seat_d) / 2 - prt_wall_min", desc="베어링 시트 둘레 벽이 최소 벽 이상인가"),
    _p("chk_seal_seat_wall", "=(hsg_boss_d - hsg_seal_seat_d) / 2 - prt_wall_min", desc="오일실 시트 둘레 벽이 최소 벽 이상인가"),
    _p("chk_web_relief", "=hsg_seal_web - hsg_relief_h - prt_wall_min", desc="이완홈 부분 웹이 최소 벽 이상인가"),
    _p("chk_relief_shoulder", "=(hsg_brg_seat_d - hsg_relief_d) / 2", desc="베어링이 웹에 닿는 어깨 폭 (>0)"),
    _p("chk_shaft_hole", "=hsg_relief_d - hsg_shaft_hole_d", desc="이완홈이 축 구멍보다 큼 (>0)"),
    _p("chk_cav_w_servo", "=hsg_cav_w - (srv_fl_w + 2 * srv_keep_clr)", desc="내부 폭이 서보 플랜지 폭 + 여유보다 큼"),
    _p("chk_coupler_fit", "=hsg_cav_w / 2 - hsg_coupler_d / 2", desc="커플러 공간이 내부 폭 안에 들어가는 여유"),
    _p("chk_shaft_in_seat", "=hsg_seal_seat_d - hsg_shaft_hole_d", desc="오일실 시트가 축 구멍보다 큼 (>0)"),
    _p("chk_shaft_over_spline", "=hsg_z_shaft_in - ref_z_tip", desc="참조 축이 스플라인 끝 위에서 시작 (>=0)"),
    _p("chk_coupler_engage", "=hsg_shaft_engage - hsg_min_engage",
       desc="경고: 음수면 커플러 구간(12 mm)이 짧아 축 물림 길이가 부족할 수 있음 — PRD-05에서 결정"),
]


# ---------------------------------------------------------------------------
# 시트 도우미
# ---------------------------------------------------------------------------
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
            for col in "BD":
                sheet.setBackground("{}{}".format(col, r), STATUS_COLOR[status])
        r += 1
    return r


def _extend(sheet, rows, notes):
    clash = [r[0] for r in rows if r[0] != "#" and r[1] is not None and sheet.getCellFromAlias(r[0])]
    if clash:
        raise RuntimeError("{} 시트에 이미 있는 alias 가 있어 중단합니다: {}".format(sheet.Name, ", ".join(clash)))
    last = max(int(c[1:]) for c in sheet.getUsedCells() if c.startswith("A"))
    for c in sheet.getUsedCells():  # 기존 TBD 행: 설명 열에 안내만 덧붙임
        if c.startswith("A") and sheet.getContents(c).lstrip("'") in notes:
            f = "F" + c[1:]
            old = sheet.getContents(f).lstrip("'")
            sheet.set(f, "'" + old + ("  " if old else "") + notes[sheet.getContents(c).lstrip("'")])
    _write_rows(sheet, rows, last + 1)


def extend_std(std):
    _extend(std.Tolerance, TOL_NEW, TOL_NOTES)
    _extend(std.Parts, PARTS_NEW, PARTS_NOTES)
    std.recompute()


# ---------------------------------------------------------------------------
# 스케치 도우미 (PRD-03 스크립트와 같은 방식 — 모든 치수 구속은 Params 표현식)
# ---------------------------------------------------------------------------
def _plane(body, support, name, expr, num):
    dp = body.newObject("PartDesign::Plane", name)
    dp.AttachmentSupport = [(support, "")]
    dp.MapMode = "FlatFace"
    dp.AttachmentOffset = App.Placement(App.Vector(0, 0, num), App.Rotation())
    dp.setExpression("AttachmentOffset.Base.z", expr)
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


def circle0(sk, pre, d):
    """원점(출력축 중심)에 놓인 원. d = (표현식, 수치)."""
    i = sk.addGeometry(Part.Circle(App.Vector(0, 0, 0), App.Vector(0, 0, 1), d[1] / 2.0), False)
    sk.addConstraint(Sketcher.Constraint("Coincident", i, 3, -1, 1))
    sk.addConstraint(Sketcher.Constraint("Diameter", i, d[1]))
    sk.renameConstraint(sk.ConstraintCount - 1, pre + "_d")
    sk.setExpression("Constraints." + pre + "_d", d[0])


def pad(body, sk, name, length_expr):
    p = body.newObject("PartDesign::Pad", name)
    p.Profile = sk
    p.setExpression("Length", length_expr)
    sk.Visibility = False
    return p


def pocket(body, sk, name, length_expr=None, reversed_=False):
    pk = body.newObject("PartDesign::Pocket", name)
    pk.Profile = sk
    if length_expr:
        pk.Type = "Length"
        pk.setExpression("Length", length_expr)
    else:
        pk.Type = "ThroughAll"
    pk.Reversed = reversed_
    sk.Visibility = False
    return pk


def _xy(body):
    return [f for f in body.Origin.OriginFeatures if f.Role == "XY_Plane"][0]


# ---------------------------------------------------------------------------
# Housing_Body (S1)
# ---------------------------------------------------------------------------
def build_housing_body(doc):
    b = doc.addObject("PartDesign::Body", "Housing_Body")
    b.Label = "Housing_Body"
    xy = _xy(b)
    d_bot = _plane(b, xy, "HDatum_RimFace", "Params.hsg_z_cav_bot", V["z_cav_bot"])
    d_ceil = _plane(b, xy, "HDatum_Ceiling", "Params.hsg_z_ceil", V["z_ceil"])
    d_wall = _plane(b, xy, "HDatum_FrontWallTop", "Params.hsg_z_wall_top", V["z_wall_top"])
    d_brg = _plane(b, xy, "HDatum_BearingSeatBottom", "Params.hsg_z_brg_top", V["z_brg_top"])
    d_out = _plane(b, xy, "HDatum_BossOutFace", "Params.hsg_z_boss_out", V["z_boss_out"])

    # 1) 외형 블록: 림 면(내부 바닥 높이)에서 앞벽 바깥면까지
    sk = _sketch(b, d_bot, "Outer_Sketch")
    ow = V["cav_w"] + 2 * V["wall"]
    rect(sk, "out", ("Params.hsg_out_x0", V["cav_x0"] - V["wall"]), ("Params.hsg_out_x1 - Params.hsg_out_x0",
         V["cav_x1"] - V["cav_x0"] + 2 * V["wall"]), ("Params.hsg_cav_yc - Params.hsg_out_w / 2", -ow / 2),
         ("Params.hsg_out_w", ow))
    pad(b, sk, "Outer_Pad", "Params.hsg_z_wall_top - Params.hsg_z_cav_bot")
    # 2) 내부 공간: 림 면에서 천장까지 (+Z 방향으로 파냄)
    sk = _sketch(b, d_bot, "Cavity_Sketch")
    rect(sk, "cav", ("Params.hsg_cav_x0", V["cav_x0"]), ("Params.hsg_cav_x1 - Params.hsg_cav_x0", V["cav_x1"] - V["cav_x0"]),
         ("Params.hsg_cav_yc - Params.hsg_cav_w / 2", -V["cav_w"] / 2), ("Params.hsg_cav_w", V["cav_w"]))
    pocket(b, sk, "Cavity_Pocket", "Params.hsg_z_ceil - Params.hsg_z_cav_bot", reversed_=True)
    # 3) 출력축 보스: 앞벽 바깥면에서 보스 바깥 끝까지
    sk = _sketch(b, d_wall, "Boss_Sketch")
    circle0(sk, "boss", ("Params.hsg_boss_d", V["boss_d"]))
    pad(b, sk, "Boss_Pad", "Params.hsg_z_boss_out - Params.hsg_z_wall_top")
    # 4) 626ZZ 시트: 천장(베어링 안쪽 면)에서 바깥쪽으로 brg_w
    sk = _sketch(b, d_ceil, "BearingSeat_Sketch")
    circle0(sk, "brg", ("Params.hsg_brg_seat_d", V["brg_seat_d"]))
    pocket(b, sk, "BearingSeat_Pocket", "Params.brg_w", reversed_=True)
    # 5) 베어링 이완홈: 베어링 시트 바닥에서 바깥쪽으로 hsg_relief_h
    sk = _sketch(b, d_brg, "BearingRelief_Sketch")
    circle0(sk, "rel", ("Params.hsg_relief_d", V["relief_d"]))
    pocket(b, sk, "BearingRelief_Pocket", "Params.hsg_relief_h", reversed_=True)
    # 6) TC 오일실 시트: 보스 바깥 끝에서 안쪽으로 seal_w
    sk = _sketch(b, d_out, "SealSeat_Sketch")
    circle0(sk, "seal", ("Params.hsg_seal_seat_d", V["seal_seat_d"]))
    pocket(b, sk, "SealSeat_Pocket", "Params.seal_w")
    # 7) 웹 축 구멍: 보스 바깥 끝에서 안쪽으로 관통
    sk = _sketch(b, d_out, "ShaftHole_Sketch")
    circle0(sk, "shaft", ("Params.hsg_shaft_hole_d", V["shaft_hole_d"]))
    pocket(b, sk, "ShaftHole_Pocket")
    b.Tip = b.Group[-1]
    return b


# ---------------------------------------------------------------------------
# 참조 부품 / 커플러 간섭 검사 공간 — 각각 Body 1개 (원통·링)
# ---------------------------------------------------------------------------
def _ring_body(doc, name, z_expr, z_num, circles, length_expr):
    b = doc.addObject("PartDesign::Body", name)
    b.Label = name
    dp = _plane(b, _xy(b), name + "_Datum", z_expr, z_num)
    sk = _sketch(b, dp, name + "_Sketch")
    for pre, d in circles:
        circle0(sk, pre, d)
    pad(b, sk, name + "_Pad", length_expr)
    b.Tip = b.Group[-1]
    return b


def build_refs(doc):
    bearing = _ring_body(doc, "Ref_Bearing", "Params.hsg_z_ceil", V["z_ceil"],
                         [("od", ("Params.brg_od", V["brg_od"])), ("id", ("Params.brg_id", V["brg_id"]))], "Params.brg_w")
    seal = _ring_body(doc, "Ref_Seal", "Params.hsg_z_boss_out - Params.seal_w", V["z_boss_out"] - 5.0,
                      [("od", ("Params.seal_od", V["seal_od"])), ("id", ("Params.seal_id", V["seal_id"]))], "Params.seal_w")
    shaft = _ring_body(doc, "Ref_Shaft", "Params.hsg_z_shaft_in", 17.9,
                       [("d", ("Params.shaft_d", V["shaft_d"]))], "Params.hsg_ref_shaft_len")
    coupler = _ring_body(doc, "Coupler_Keepout", "Params.ref_z_tower_top", 10.0,
                         [("d", ("Params.hsg_coupler_d", V["coupler_d"]))], "Params.hsg_coupler_zone")
    return bearing, seal, shaft, coupler


# ---------------------------------------------------------------------------
# 서보 참조(링크) / 단면 객체
# ---------------------------------------------------------------------------
def build_servo_links(doc):
    sdoc = App.getDocument(SERVO_DOC) if SERVO_DOC in App.listDocuments() else App.openDocument(REF_PATH)
    out = []
    for src, name in (("Servo_Body", "Ref_Servo"), ("Servo_Keepout", "Ref_ServoKeepout")):  # 링크: 원점 일치
        ln = doc.addObject("App::Link", name)
        ln.setLink(sdoc.getObject(src))
        ln.Label = name
        out.append(ln)
    return out


def build_sections(doc, bodies):
    """XZ 평면(y = 0, 출력축을 지나는 면)의 단면. 앞쪽 절반(y < 0)을 잘라내서 '정면(Front)' 뷰에서 단면이 보인다."""
    grp = doc.addObject("App::DocumentObjectGroup", "Section_View")
    cutter = doc.addObject("Part::Box", "Section_Cutter")
    cutter.Length, cutter.Width, cutter.Height = 400, 200, 400
    cutter.Placement = App.Placement(App.Vector(-200, -200, -200), App.Rotation())
    cutter.Label = "Section_Cutter (보기용 절단 도구)"
    cuts = []
    for src in bodies:
        c = doc.addObject("Part::Cut", "Section_" + src.Name)
        c.Base, c.Tool = src, cutter
        c.Label = "Section_" + src.Name
        cuts.append(c)
    grp.addObjects([cutter] + cuts)
    return grp, cutter, cuts


# ---------------------------------------------------------------------------
def main():
    if os.path.exists(HSG_PATH):
        raise RuntimeError("기존 파일이 있어 중단합니다 (덮어쓰기 금지): " + HSG_PATH)
    if HSG_DOC in App.listDocuments():
        raise RuntimeError("같은 이름의 문서가 열려 있어 중단합니다: " + HSG_DOC)
    for p in (STD_PATH, REF_PATH):
        if not os.path.exists(p):
            raise RuntimeError("필요한 파일이 없습니다: " + p)
    std = App.getDocument(STD_DOC) if STD_DOC in App.listDocuments() else App.openDocument(STD_PATH)
    if SERVO_DOC not in App.listDocuments():
        App.openDocument(REF_PATH)
    if not std.Parts.getCellFromAlias("gland_af"):  # 이미 추가했으면 건너뜀 (행 중복 방지)
        extend_std(std)
        std.save()  # 문서 간 참조 전에 새 행이 저장되어 있어야 한다

    os.makedirs(HSG_DIR, exist_ok=True)
    doc = App.newDocument(HSG_DOC)
    doc.Label = "housing-mg90s"
    doc.saveAs(HSG_PATH)  # 참조하는 쪽도 먼저 저장
    sh = doc.addObject("Spreadsheet::Sheet", "Params")
    for col, text in zip("ABCDEF", HEADER):
        sh.set(col + "1", "'" + text)
        sh.setStyle(col + "1", "bold")
    _write_rows(sh, PARAM_ROWS, 2)
    for col, width in zip("ABCDEF", (190, 120, 60, 80, 280, 420)):
        sh.setColumnWidth(col, width)
    doc.recompute()

    body = build_housing_body(doc)
    bearing, seal, shaft, coupler = build_refs(doc)
    servo, servo_keep = build_servo_links(doc)
    doc.recompute()
    grp, cutter, cuts = build_sections(doc, [body, bearing, seal, shaft, servo, coupler])
    doc.recompute()

    if App.GuiUp:
        colors = {"Housing_Body": (0.62, 0.64, 0.68), "Ref_Bearing": (0.95, 0.80, 0.20), "Ref_Seal": (0.85, 0.25, 0.25),
                  "Ref_Shaft": (0.80, 0.82, 0.85), "Ref_Servo": (0.45, 0.55, 0.70), "Coupler_Keepout": (0.25, 0.75, 0.40)}
        for o in doc.Objects:
            if o.TypeId in ("PartDesign::Plane", "Sketcher::SketchObject"):
                o.ViewObject.Visibility = False
        for n, c in colors.items():
            v = doc.getObject(n).ViewObject
            if n == "Ref_Servo":  # 링크 객체는 ShapeColor 가 없다 → 재질 덮어쓰기
                v.OverrideMaterial = True
                v.ShapeMaterial.DiffuseColor = c
            else:
                v.ShapeColor = c
            v.Visibility = True
        doc.Housing_Body.ViewObject.Transparency = 35
        doc.Coupler_Keepout.ViewObject.Transparency = 60
        v = servo_keep.ViewObject  # Servo_Keepout: 기본 숨김
        v.OverrideMaterial = True
        v.ShapeMaterial.DiffuseColor = (0.95, 0.55, 0.15)
        v.ShapeMaterial.Transparency = 0.7
        for c in cuts:  # 단면 객체: 기본 숨김
            c.ViewObject.ShapeColor = colors[c.Base.Name]
            c.ViewObject.Visibility = False
        doc.Section_Coupler_Keepout.ViewObject.Transparency = 50
        for o in [servo_keep, grp, cutter]:
            o.ViewObject.Visibility = False
    doc.save()
    return std, doc


if __name__ == "__main__":
    main()
