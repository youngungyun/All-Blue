# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — PRD-02 공통 파라미터 문서 생성 스크립트 (FreeCAD 1.1)

생성 파일 (../ 기준)
  arm-std.FCStd       공통 파라미터 Spreadsheet 6개 (Fastener, Tolerance, Print, Parts, Servo, Interface)
  arm-std-demo.FCStd  참조 방식 검증용 체결 시편 (로컬 Params → arm_std# 참조 → Sketch / Pad / Pocket)

원칙
  - FCStd 파일이 원본이다. 이 스크립트는 재현 기록용이다.
  - 대상 파일이 하나라도 이미 있으면 아무것도 만들지 않고 중단한다 (덮어쓰기 금지).
  - TBD 항목은 값과 alias를 비워 둔다 → 다른 문서에서 참조할 수 없다.
  - ASSUMED 항목은 임시값을 가지며 모델링에 쓸 수 있다.

실행
  FreeCAD GUI: 매크로 > 매크로 실행
  명령줄:     FreeCADCmd.exe build-arm-std.py
"""
import os

import FreeCAD as App
import Part
import Sketcher

try:
    _SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _SCRIPT_DIR = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\common\scripts"
COMMON_DIR = os.path.normpath(os.path.join(_SCRIPT_DIR, ".."))
STD_PATH = os.path.join(COMMON_DIR, "arm-std.FCStd")
DEMO_PATH = os.path.join(COMMON_DIR, "arm-std-demo.FCStd")
STD_DOC = "arm_std"  # 문서 간 참조에 쓰는 내부 이름 (arm_std#Sheet.alias)
DEMO_DOC = "arm_std_demo"

# ---------------------------------------------------------------------------
# 상태 표시
# ---------------------------------------------------------------------------
STATUS_COLOR = {
    "GIVEN": (0.80, 0.88, 1.00),
    "MEASURED": (0.80, 1.00, 0.80),
    "CALC": (0.88, 0.88, 0.88),
    "ASSUMED": (1.00, 0.95, 0.65),
    "TBD": (1.00, 0.78, 0.78),
}
SECTION_COLOR = (0.30, 0.35, 0.45)
HEADER = ("이름", "값", "단위", "상태", "출처", "설명")

# 행 정의
#   ("#", "섹션 제목")
#   (alias, value, unit, status, source, desc)   value는 FreeCAD 셀 입력 그대로 ("=3.4 mm", "3", "'MG90S")
#   TBD 행: alias 자리에 표시용 이름, value = None → alias를 만들지 않는다


def S(title):
    return ("#", title)


# ---------------------------------------------------------------------------
# Fastener — 체결 규격 선택 + ISO 규격표 + 출력용 파생값
# ---------------------------------------------------------------------------
FS_SIZES = [  # (fs_size 값, 태그)
    ("2", "m2"), ("2.5", "m2p5"), ("3", "m3"), ("4", "m4"), ("5", "m5"),
]
FS_TABLE = {  # 항목: (단위, 출처, 설명, {태그: 값})
    "d": ("mm", "ISO 261", "공칭 지름", {"m2": 2, "m2p5": 2.5, "m3": 3, "m4": 4, "m5": 5}),
    "clear": ("mm", "ISO 273 medium", "관통 구멍", {"m2": 2.4, "m2p5": 2.9, "m3": 3.4, "m4": 4.5, "m5": 5.5}),
    "head_d": ("mm", "ISO 4762", "육각 렌치 볼트 머리 지름", {"m2": 3.8, "m2p5": 4.5, "m3": 5.5, "m4": 7.0, "m5": 8.5}),
    "head_h": ("mm", "ISO 4762", "머리 높이", {"m2": 2.0, "m2p5": 2.5, "m3": 3.0, "m4": 4.0, "m5": 5.0}),
    "nut_af": ("mm", "ISO 4032", "육각 너트 대변", {"m2": 4.0, "m2p5": 5.0, "m3": 5.5, "m4": 7.0, "m5": 8.0}),
    "nut_t": ("mm", "ISO 4032", "육각 너트 두께", {"m2": 1.6, "m2p5": 2.0, "m3": 2.4, "m4": 3.2, "m5": 4.7}),
    "washer_d": ("mm", "ISO 7089", "평와셔 외경", {"m2": 5.0, "m2p5": 6.0, "m3": 7.0, "m4": 9.0, "m5": 10.0}),
}


def _select_expr(item):
    """fs_size 값에 따라 규격표 한 열을 고르는 조건식. 지원하지 않는 값이면 0."""
    expr = "0 mm"
    for size, tag in reversed(FS_SIZES):
        expr = "(fs_size == {} ? t_{}_{} : {})".format(size, tag, item, expr)
    return "=" + expr


def _size_check_expr():
    expr = "-1"
    for size, _ in reversed(FS_SIZES):
        expr = "(fs_size == {} ? 1 : {})".format(size, expr)
    return "=" + expr


FASTENER_ROWS = [
    S("선택 — 사용자가 바꾸는 유일한 값"),
    ("fs_size", "3", "-", "ASSUMED", "PRD-02 승인 (2026-10-21)", "체결 규격 M 번호. 지원: 2, 2.5, 3, 4, 5"),
    S("규격표 — ISO 공칭값 (직접 수정 금지)"),
]
for _size, _tag in FS_SIZES:
    for _item, (_unit, _src, _desc, _vals) in FS_TABLE.items():
        FASTENER_ROWS.append(("t_{}_{}".format(_tag, _item), "={} mm".format(_vals[_tag]), _unit, "GIVEN", _src,
                              "M{} {}".format(_size, _desc)))
FASTENER_ROWS += [
    ("열압입 인서트 구멍", None, "mm", "TBD", "TBD-09", "제품마다 다름, 사용 여부 미정"),
    S("선택값 — fs_size에 따라 규격표에서 선택"),
]
for _item, (_unit, _src, _desc, _vals) in FS_TABLE.items():
    FASTENER_ROWS.append(("fs_" + _item, _select_expr(_item), _unit, "CALC", "규격표", _desc))
FASTENER_ROWS += [
    S("출력용 파생값 — 모듈 형상은 이 값만 참조"),
    ("fs_hole_d", "=fs_clear + Tolerance.tol_hole", "mm", "CALC", "fs_clear + tol_hole", "출력 관통 구멍 지름"),
    ("fs_cbore_d", "=fs_head_d + Tolerance.tol_cbore", "mm", "CALC", "fs_head_d + tol_cbore", "카운터보어 지름"),
    ("fs_cbore_h", "=fs_head_h + Tolerance.tol_depth", "mm", "CALC", "fs_head_h + tol_depth", "카운터보어 깊이"),
    ("fs_nut_pocket_af", "=fs_nut_af + Tolerance.tol_nut", "mm", "CALC", "fs_nut_af + tol_nut", "너트 포켓 대변"),
    ("fs_nut_pocket_t", "=fs_nut_t + Tolerance.tol_depth", "mm", "CALC", "fs_nut_t + tol_depth", "너트 포켓 깊이"),
    ("fs_nut_corner_d", "=fs_nut_pocket_af / cos(30 deg)", "mm", "CALC", "대변 / cos30", "너트 포켓 꼭짓점 지름"),
    ("fs_edge_min", "=max(max(fs_washer_d; fs_nut_corner_d); fs_cbore_d) / 2 + Print.prt_wall_min", "mm", "CALC",
     "max(와셔, 너트 꼭짓점, 카운터보어)/2 + 최소 벽", "구멍 중심 ~ 부품 가장자리 최소 거리"),
    ("fs_boss_min_d", "=2 * fs_edge_min", "mm", "CALC", "2 × fs_edge_min", "체결 보스 최소 지름"),
    ("fs_trap_t_min", "=fs_nut_pocket_t + Print.prt_wall_min", "mm", "CALC", "너트 포켓 깊이 + 최소 벽",
     "너트 포켓 부위 최소 두께"),
    ("fs_cbore_t_min", "=fs_cbore_h + Print.prt_wall_min", "mm", "CALC", "카운터보어 깊이 + 최소 벽",
     "카운터보어 부위 최소 두께"),
    S("검사 — 음수면 위반"),
    ("chk_fs_size", _size_check_expr(), "-", "CALC", "fs_size", "지원 규격이면 1, 아니면 -1"),
]

# ---------------------------------------------------------------------------
# Tolerance — 출력 공차 (ASSUMED, 공차 시편으로 보정 예정)
# ---------------------------------------------------------------------------
TOLERANCE_ROWS = [
    S("FDM 끼움 공차 — 공차 시편 측정 후 MEASURED로 갱신"),
    ("tol_hole", "=0.1 mm", "mm", "ASSUMED", "초기 가정", "관통 구멍 추가 여유 (FDM 구멍은 작게 나옴)"),
    ("tol_cbore", "=0.4 mm", "mm", "ASSUMED", "초기 가정", "카운터보어 지름 여유"),
    ("tol_nut", "=0.2 mm", "mm", "ASSUMED", "초기 가정", "너트 포켓 대변 여유"),
    ("tol_depth", "=0.2 mm", "mm", "ASSUMED", "초기 가정", "포켓·카운터보어 깊이 여유"),
    ("tol_slide", "=0.3 mm", "mm", "ASSUMED", "기존 MG996R 하우징 Clearance", "미끄럼 끼움 (편측)"),
    ("베어링 압입 시트", None, "mm", "TBD", "PRD-04 시편", "626ZZ 외경 시트 공차"),
    ("오일실 압입 구멍", None, "mm", "TBD", "PRD-04 시편", "TC 오일실 외경 시트 공차"),
]

# ---------------------------------------------------------------------------
# Print — 출력 조건
# ---------------------------------------------------------------------------
PRINT_ROWS = [
    S("출력 조건 — Bambu Lab H2S"),
    ("prt_nozzle", "=0.4 mm", "mm", "ASSUMED", "초기 가정", "노즐 지름"),
    ("prt_layer", "=0.2 mm", "mm", "ASSUMED", "초기 가정", "층 높이"),
    ("prt_wall_min", "=4 * prt_nozzle", "mm", "ASSUMED", "노즐 × 4 둘레", "구조부 최소 벽 두께"),
    ("수밀 벽 최소 두께", None, "mm", "TBD", "PRD-04", "기존 MG996R 하우징은 4 mm"),
    ("출력 재료", None, "-", "TBD", "TBD-05", "PLA / PETG / ASA"),
]

# ---------------------------------------------------------------------------
# Parts — 보유 구매 부품
# ---------------------------------------------------------------------------
PARTS_ROWS = [
    S("출력축 — 보유 Ø6 스테인리스"),
    ("shaft_d", "=6 mm", "mm", "GIVEN", "보유 부품 (실측 시 MEASURED)", "축 지름"),
    ("축 길이", None, "mm", "TBD", "TBD-07", "보유 축 실측"),
    ("축 평면(D컷) 여부", None, "-", "TBD", "TBD-07", ""),
    ("축 보유 수량", None, "ea", "TBD", "TBD-07", ""),
    S("베어링 — 626ZZ"),
    ("brg_id", "=6 mm", "mm", "GIVEN", "626ZZ 규격", "내경"),
    ("brg_od", "=19 mm", "mm", "GIVEN", "626ZZ 규격", "외경"),
    ("brg_w", "=6 mm", "mm", "GIVEN", "626ZZ 규격", "폭"),
    ("626ZZ 보유 수량", None, "ea", "TBD", "TBD-07", "J1-A 채택 시 추가 구매 여부와 연관"),
    S("축 씰 — TC 6×16×5"),
    ("seal_id", "=6 mm", "mm", "GIVEN", "TC 6×16×5 규격", "내경"),
    ("seal_od", "=16 mm", "mm", "GIVEN", "TC 6×16×5 규격", "외경"),
    ("seal_w", "=5 mm", "mm", "GIVEN", "TC 6×16×5 규격", "폭"),
    ("오일실 허용 압력", None, "MPa", "TBD", "제품 사양", "시험 수심(R-04) 판단"),
    ("오일실 보유 수량", None, "ea", "TBD", "TBD-07", ""),
    S("케이블 글랜드 — PG9"),
    ("gland_thread_d", "=15.2 mm", "mm", "GIVEN", "기존 motor-case 파라미터 설명", "PG9 나사 외경"),
    ("gland_hole_d", "=15.5 mm", "mm", "ASSUMED", "기존 motor-case PG9HoleDiameter", "장착 구멍 지름"),
    ("글랜드 육각 대변", None, "mm", "TBD", "실측", ""),
    ("글랜드 높이", None, "mm", "TBD", "실측", ""),
    ("적용 케이블 외경 범위", None, "mm", "TBD", "제품 사양", ""),
    S("케이블"),
    ("3심 케이블 외경", None, "mm", "TBD", "실측", ""),
]

# ---------------------------------------------------------------------------
# Servo — 서보 참조값 (교체 시 이 시트만 바꾼다)
# ---------------------------------------------------------------------------
SERVO_ROWS = [
    S("서보 — MG90S (참고값, 실측 전 확정 아님)"),
    ("srv_name", "'MG90S", "-", "GIVEN", "요구사항", "현재 기준 서보"),
    ("srv_body_w", "=12.5 mm", "mm", "GIVEN", "요구사항 참고값", "본체 폭"),
    ("srv_body_l", "=22.4 mm", "mm", "GIVEN", "요구사항 참고값", "본체 길이"),
    ("srv_mount_l", "=31.8 mm", "mm", "GIVEN", "요구사항 참고값", "장착부 전체 길이"),
    ("srv_total_h", "=32.9 mm", "mm", "GIVEN", "요구사항 참고값 (도면 기준)", "전체 높이"),
    ("srv_stall_torque", "=1.8", "kgf·cm", "GIVEN", "구매 제품 설명 @6V", "정지 토크 — 연속 사용 토크 아님"),
    ("출력축 중심 위치", None, "mm", "TBD", "PRD-03 실측", ""),
    ("출력 스플라인 규격", None, "-", "TBD", "PRD-03 실측", ""),
    ("장착 구멍 간격", None, "mm", "TBD", "PRD-03 실측", ""),
    ("장착 구멍 지름", None, "mm", "TBD", "PRD-03 실측", ""),
    ("장착 탭 두께·높이", None, "mm", "TBD", "PRD-03 실측", ""),
    ("케이블 인출 위치", None, "mm", "TBD", "PRD-03 실측", ""),
]

# ---------------------------------------------------------------------------
# Interface — 표준 인터페이스 (PRD-02에서는 목록만, 치수 확정 금지)
# ---------------------------------------------------------------------------
INTERFACE_ROWS = [
    S("IF-01 하우징 마운팅 탭"),
    ("if_lug_fs", "=Fastener.fs_size", "-", "CALC", "Fastener.fs_size", "탭 체결 규격 = 공통 체결 규격"),
    ("탭 개수·피치·두께·위치", None, "mm", "TBD", "PRD-04", ""),
    S("IF-02 출력축"),
    ("if_shaft_d", "=Parts.shaft_d", "mm", "CALC", "Parts.shaft_d", "출력축 지름"),
    ("축 돌출 길이", None, "mm", "TBD", "PRD-04 / 05", ""),
    ("축 평면·핀 가공", None, "-", "TBD", "PRD-05", ""),
    S("IF-03 출력 허브 / 플랜지"),
    ("볼트 PCD·볼트 수·플랜지 두께", None, "mm", "TBD", "PRD-05", "기어 장착 겸용"),
    S("IF-04 관절 클레비스 + 수동 피벗"),
    ("클레비스 내폭·피벗 볼트·동축 기준", None, "mm", "TBD", "PRD-05 / 06", ""),
    S("IF-05 링크 끝단"),
    ("축간 길이 정의·끝단 패턴", None, "mm", "TBD", "PRD-07", ""),
    S("IF-06 본체 장착"),
    ("본체 지름·볼트 패턴", None, "mm", "TBD", "PRD-10", "개념 모델 Ø120 참조형상"),
    S("IF-07 그리퍼 장착"),
    ("장착면 패턴", None, "mm", "TBD", "PRD-11", ""),
    S("IF-08 케이블 경로"),
    ("케이블 외경·클립 간격", None, "mm", "TBD", "PRD-10", ""),
]

STD_SHEETS = [
    ("Fastener", FASTENER_ROWS),
    ("Tolerance", TOLERANCE_ROWS),
    ("Print", PRINT_ROWS),
    ("Parts", PARTS_ROWS),
    ("Servo", SERVO_ROWS),
    ("Interface", INTERFACE_ROWS),
]

# ---------------------------------------------------------------------------
# Demo — 체결 시편 로컬 Params
#   [공통 참조]  공통 값과 같은 alias 이름, 값은 arm_std#... 참조
#   [모듈 고유]  demo_ 접두사
# ---------------------------------------------------------------------------
_REF = "{}#Fastener.".format(STD_DOC)
DEMO_ROWS = [
    S("공통 참조 — arm_std에서 가져옴 (여기서 수정 금지)"),
    ("fs_size", "=" + _REF + "fs_size", "-", "CALC", _REF + "fs_size", "현재 체결 규격"),
    ("fs_hole_d", "=" + _REF + "fs_hole_d", "mm", "CALC", _REF + "fs_hole_d", ""),
    ("fs_cbore_d", "=" + _REF + "fs_cbore_d", "mm", "CALC", _REF + "fs_cbore_d", ""),
    ("fs_cbore_h", "=" + _REF + "fs_cbore_h", "mm", "CALC", _REF + "fs_cbore_h", ""),
    ("fs_nut_pocket_t", "=" + _REF + "fs_nut_pocket_t", "mm", "CALC", _REF + "fs_nut_pocket_t", ""),
    ("fs_nut_corner_d", "=" + _REF + "fs_nut_corner_d", "mm", "CALC", _REF + "fs_nut_corner_d", ""),
    ("fs_edge_min", "=" + _REF + "fs_edge_min", "mm", "CALC", _REF + "fs_edge_min", ""),
    ("fs_trap_t_min", "=" + _REF + "fs_trap_t_min", "mm", "CALC", _REF + "fs_trap_t_min", ""),
    ("fs_cbore_t_min", "=" + _REF + "fs_cbore_t_min", "mm", "CALC", _REF + "fs_cbore_t_min", ""),
    S("모듈 고유 — 체결 시편"),
    ("demo_t_extra", "=1 mm", "mm", "ASSUMED", "PRD-02", "시편 두께 여유"),
    ("demo_t", "=max(fs_trap_t_min; fs_cbore_t_min) + demo_t_extra", "mm", "CALC", "최소 두께 + 여유", "시편 두께"),
    ("demo_pitch", "=2 * fs_edge_min", "mm", "CALC", "2 × fs_edge_min", "구멍 중심 간격"),
    ("demo_len", "=2 * demo_pitch + 2 * fs_edge_min", "mm", "CALC", "구멍 3개 + 양끝 여유", "시편 길이 (X)"),
    ("demo_w", "=2 * fs_edge_min", "mm", "CALC", "2 × fs_edge_min", "시편 폭 (Y)"),
    S("검사 — 음수면 위반"),
    ("chk_demo_trap", "=demo_t - fs_trap_t_min", "mm", "CALC", "", "너트 포켓 부위 두께 여유"),
    ("chk_demo_cbore", "=demo_t - fs_cbore_t_min", "mm", "CALC", "", "카운터보어 부위 두께 여유"),
]


# ---------------------------------------------------------------------------
# Spreadsheet 작성
# ---------------------------------------------------------------------------
def fill_sheet(sheet, rows):
    for col, text in zip("ABCDEF", HEADER):
        sheet.set(col + "1", "'" + text)
        sheet.setStyle(col + "1", "bold")
    r = 2
    for row in rows:
        if row[0] == "#":
            sheet.set("A{}".format(r), "'--- {} ---".format(row[1]))
            sheet.setStyle("A{}".format(r), "bold")
            for col in "ABCDEF":
                sheet.setBackground("{}{}".format(col, r), SECTION_COLOR)
                sheet.setForeground("{}{}".format(col, r), (1.0, 1.0, 1.0))
            r += 1
            continue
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
    # 범례
    sheet.set("H1", "'상태 범례")
    sheet.setStyle("H1", "bold")
    legend = [
        ("GIVEN", "규격·제품 설명·요구사항 값 (실측 전 확정 아님)"),
        ("MEASURED", "실측값"),
        ("CALC", "계산값 — 직접 수정 금지"),
        ("ASSUMED", "임시값 — 모델링 가능, 검증 대상"),
        ("TBD", "미정 — 값·alias 없음, 참조 불가"),
    ]
    for i, (status, text) in enumerate(legend, start=2):
        sheet.set("H{}".format(i), "'" + status)
        sheet.setBackground("H{}".format(i), STATUS_COLOR[status])
        sheet.set("I{}".format(i), "'" + text)
    for col, width in zip("ABCDEFGHI", (190, 90, 60, 80, 260, 300, 20, 90, 300)):
        sheet.setColumnWidth(col, width)


# ---------------------------------------------------------------------------
# 체결 시편 형상
# ---------------------------------------------------------------------------
def _attach(sketch, plane, z_expr=None):
    sketch.AttachmentSupport = [(plane, "")]
    sketch.MapMode = "FlatFace"
    if z_expr:
        sketch.setExpression(".AttachmentOffset.Base.z", z_expr)


def _circle_at(sketch, x_sign, d_expr, name):
    """X축 위의 원. x_sign: -1 / 0 / +1 × demo_pitch."""
    i = sketch.addGeometry(Part.Circle(App.Vector(x_sign * 10, 0, 0), App.Vector(0, 0, 1), 1.5), False)
    if x_sign == 0:
        sketch.addConstraint(Sketcher.Constraint("Coincident", i, 3, -1, 1))
    else:
        sketch.addConstraint(Sketcher.Constraint("PointOnObject", i, 3, -1))
        c = sketch.addConstraint(Sketcher.Constraint("DistanceX", -1, 1, i, 3, x_sign * 10.0))
        sketch.renameConstraint(c, name + "_x")
        sketch.setExpression("Constraints." + name + "_x", ("" if x_sign > 0 else "-") + "Params.demo_pitch")
    c = sketch.addConstraint(Sketcher.Constraint("Diameter", i, 3.0))
    sketch.renameConstraint(c, name + "_d")
    sketch.setExpression("Constraints." + name + "_d", d_expr)


def build_demo_body(doc):
    body = doc.addObject("PartDesign::Body", "Demo_Body")
    xy = [f for f in body.Origin.OriginFeatures if f.Role == "XY_Plane"][0]

    # 1) 외형: 원점 대칭 사각형 demo_len × demo_w, 두께 demo_t
    sk = body.newObject("Sketcher::SketchObject", "Demo_BlockSketch")
    _attach(sk, xy)
    pts = [App.Vector(-15, -5, 0), App.Vector(15, -5, 0), App.Vector(15, 5, 0), App.Vector(-15, 5, 0)]
    for k in range(4):
        sk.addGeometry(Part.LineSegment(pts[k], pts[(k + 1) % 4]), False)
    for k in range(4):
        sk.addConstraint(Sketcher.Constraint("Coincident", k, 2, (k + 1) % 4, 1))
    sk.addConstraint(Sketcher.Constraint("Horizontal", 0))
    sk.addConstraint(Sketcher.Constraint("Horizontal", 2))
    sk.addConstraint(Sketcher.Constraint("Vertical", 1))
    sk.addConstraint(Sketcher.Constraint("Vertical", 3))
    sk.addConstraint(Sketcher.Constraint("Symmetric", 0, 1, 2, 1, -1, 1))
    c = sk.addConstraint(Sketcher.Constraint("DistanceX", 0, 1, 0, 2, 30.0))
    sk.renameConstraint(c, "demo_len")
    sk.setExpression("Constraints.demo_len", "Params.demo_len")
    c = sk.addConstraint(Sketcher.Constraint("DistanceY", 1, 1, 1, 2, 10.0))
    sk.renameConstraint(c, "demo_w")
    sk.setExpression("Constraints.demo_w", "Params.demo_w")
    pad = body.newObject("PartDesign::Pad", "Demo_BlockPad")
    pad.Profile = sk
    pad.setExpression("Length", "Params.demo_t")
    sk.Visibility = False

    # 2) 관통 구멍 3개 (윗면에서 전체 관통): 왼쪽 = 카운터보어, 가운데 = 너트 포켓, 오른쪽 = 관통 구멍만
    sk = body.newObject("Sketcher::SketchObject", "Demo_HoleSketch")
    _attach(sk, xy, "Params.demo_t")
    _circle_at(sk, -1, "Params.fs_hole_d", "hole_l")
    _circle_at(sk, 0, "Params.fs_hole_d", "hole_c")
    _circle_at(sk, 1, "Params.fs_hole_d", "hole_r")
    pk = body.newObject("PartDesign::Pocket", "Demo_HolePocket")
    pk.Profile = sk
    pk.Type = "ThroughAll"
    sk.Visibility = False

    # 3) 카운터보어 (윗면, 왼쪽 구멍)
    sk = body.newObject("Sketcher::SketchObject", "Demo_CboreSketch")
    _attach(sk, xy, "Params.demo_t")
    _circle_at(sk, -1, "Params.fs_cbore_d", "cbore")
    pk = body.newObject("PartDesign::Pocket", "Demo_CborePocket")
    pk.Profile = sk
    pk.Type = "Length"
    pk.setExpression("Length", "Params.fs_cbore_h")
    sk.Visibility = False

    # 4) 육각 너트 포켓 (아랫면, 가운데 구멍) — 꼭짓점 지름 fs_nut_corner_d인 정육각형
    sk = body.newObject("Sketcher::SketchObject", "Demo_NutSketch")
    _attach(sk, xy)
    import math
    ci = sk.addGeometry(Part.Circle(App.Vector(0, 0, 0), App.Vector(0, 0, 1), 3.2), True)
    sk.addConstraint(Sketcher.Constraint("Coincident", ci, 3, -1, 1))
    c = sk.addConstraint(Sketcher.Constraint("Diameter", ci, 6.4))
    sk.renameConstraint(c, "nut_corner_d")
    sk.setExpression("Constraints.nut_corner_d", "Params.fs_nut_corner_d")
    v = [App.Vector(3.2 * math.cos(math.radians(60 * k)), 3.2 * math.sin(math.radians(60 * k)), 0) for k in range(6)]
    lines = [sk.addGeometry(Part.LineSegment(v[k], v[(k + 1) % 6]), False) for k in range(6)]
    for k in range(6):
        sk.addConstraint(Sketcher.Constraint("Coincident", lines[k], 2, lines[(k + 1) % 6], 1))
        sk.addConstraint(Sketcher.Constraint("PointOnObject", lines[k], 1, ci))
    for k in range(1, 6):
        sk.addConstraint(Sketcher.Constraint("Equal", lines[0], lines[k]))
    sk.addConstraint(Sketcher.Constraint("Horizontal", lines[1]))  # 60°–120° 변 = 윗변
    pk = body.newObject("PartDesign::Pocket", "Demo_NutPocket")
    pk.Profile = sk
    pk.Type = "Length"
    pk.Reversed = True  # 아랫면(z=0)에서 위로 파고 들어감
    pk.setExpression("Length", "Params.fs_nut_pocket_t")
    sk.Visibility = False

    body.Tip = pk
    return body


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------
def main():
    existing = [p for p in (STD_PATH, DEMO_PATH) if os.path.exists(p)]
    if existing:
        raise RuntimeError("기존 파일이 있어 중단합니다 (덮어쓰기 금지): " + ", ".join(existing))
    for name in (STD_DOC, DEMO_DOC):
        if name in App.listDocuments():
            raise RuntimeError("같은 이름의 문서가 열려 있어 중단합니다: " + name)
    if not os.path.isdir(COMMON_DIR):
        os.makedirs(COMMON_DIR)

    std = App.newDocument(STD_DOC)
    std.Label = "arm-std"
    for sheet_name, rows in STD_SHEETS:
        fill_sheet(std.addObject("Spreadsheet::Sheet", sheet_name), rows)
    std.recompute()
    std.saveAs(STD_PATH)  # 문서 간 참조 전에 저장되어 있어야 한다

    demo = App.newDocument(DEMO_DOC)
    demo.Label = "arm-std-demo"
    demo.saveAs(DEMO_PATH)  # 참조하는 쪽 문서도 저장되어 있어야 문서 간 식을 넣을 수 있다
    fill_sheet(demo.addObject("Spreadsheet::Sheet", "Params"), DEMO_ROWS)
    demo.recompute()
    build_demo_body(demo)
    demo.recompute()
    demo.save()
    return std, demo


if __name__ == "__main__":
    main()
