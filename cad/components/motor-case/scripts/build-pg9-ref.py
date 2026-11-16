# -*- coding: utf-8 -*-
"""
PG9 케이블 글랜드 참조 모델 (FreeCAD 1.1, FreeCADCmd) — 새 파일 motor-case/pg9-ref.FCStd (이미 있으면 중단).
목적: 하우징 안에서 서보와의 유격·충돌 확인. 외형만 단순하게 (나사산은 원통, 돔 너트·오링은 제외).
로컬 좌표: 원점 = 몸통 육각 머리 아랫면(벽 바깥면) 중심, +Z = 하우징 안쪽 방향(나사가 들어가는 방향), 육각 평평한 면이 ±Y 를 향함.
"""
import os

import FreeCAD as App

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\geonhee\AllBlue\cad\components\motor-case\scripts"
OUT = os.path.normpath(os.path.join(HERE, "..", "pg9-ref.FCStd"))
if os.path.exists(OUT):
    raise RuntimeError("이미 파일이 있습니다. 덮어쓰지 않습니다: " + OUT)
COL = {"GIVEN": (0.80, 0.88, 1.00), "MEASURED": (0.80, 1.00, 0.80), "CALC": (0.88, 0.88, 0.88), "ASSUMED": (1.00, 0.95, 0.65), "TBD": (1.00, 0.78, 0.78)}
doc = App.newDocument("pg9_ref")
sh = doc.addObject("Spreadsheet::Sheet", "Params"); sh.Label = "Params"
for c, t in zip("ABCDE", ("이름", "값", "상태", "출처", "설명")):
    sh.set(c + "1", "'" + t); sh.setStyle(c + "1", "bold")
ROWS = [
    ("--- 카탈로그 (SIZE TIP 표, PG9) ---",),
    ("cat_cable_min", "=4 mm", "GIVEN", "카탈로그 CR", "케이블 적용 범위 하한"),
    ("cat_cable_max", "=8 mm", "GIVEN", "카탈로그 CR", "케이블 적용 범위 상한"),
    ("thread_od", "=15.2 mm", "GIVEN", "카탈로그 OD", "나사 외경 (나사산은 원통으로 표현)"),
    ("cat_thread_len", "=8.2 mm", "GIVEN", "카탈로그 TH", "나사 길이 (카탈로그, 실측은 아래)"),
    ("cat_spanner", "=22 mm", "GIVEN", "카탈로그 SS", "스패너 크기 (너트 대변과 비교용)"),
    ("--- 실측 (버니어 캘리퍼, 사용자, 2026-10-23) ---",),
    ("body_hex_af", "=17.62 mm", "MEASURED", "사용자 실측", "제품 몸통 육각 머리 대변 (나사 외경 +2.4 로 작아 재확인 필요)"),
    ("body_hex_h", "=5.02 mm", "MEASURED", "사용자 실측", "제품 몸통 육각 머리 높이"),
    ("nut_af", "=21.75 mm", "MEASURED", "사용자 실측", "안쪽 잠금 너트 대변"),
    ("nut_h", "=4.94 mm", "MEASURED", "사용자 실측", "안쪽 잠금 너트 높이(두께)"),
    ("thread_len", "=8.6 mm", "MEASURED", "사용자 실측", "나사 길이 (육각 머리 아랫면 ~ 나사 끝)"),
    ("--- 가정 (측정 안 함) ---",),
    ("wall_t", "=4 mm", "ASSUMED", "motor-case 벽 두께", "장착 벽 두께 (오링은 무시: 머리 아랫면이 벽 바깥면에 바로 닿음)"),
    ("bore_d", "=8 mm", "ASSUMED", "카탈로그 CR 상한", "몸통 케이블 관통 구멍 지름 (키프아웃 표시용)"),
    ("--- 파생 ---",),
    ("nut_af_corner", "=nut_af / cos(30 deg)", "CALC", "계산", "너트 대각(모서리 ~ 모서리)"),
    ("body_hex_corner", "=body_hex_af / cos(30 deg)", "CALC", "계산", "몸통 육각 대각"),
    ("thread_inside", "=thread_len - wall_t", "CALC", "계산", "벽 안쪽 면 밖으로 나오는 나사 길이"),
    ("nut_over_thread", "=wall_t + nut_h - thread_len", "CALC", "계산", "너트가 나사 끝보다 더 나오는 길이 (양수 = 나사 끝이 너트 안에 있음)"),
    ("inside_depth", "=max(nut_h; thread_inside)", "CALC", "계산", "벽 안쪽 면 밖으로 나오는 최대 길이 (너트 또는 나사 끝)"),
]
r = 2
for row in ROWS:
    if len(row) == 1:
        sh.set("A%d" % r, "'" + row[0]); sh.setStyle("A%d" % r, "bold")
    else:
        n, v, st, src, desc = row
        sh.set("A%d" % r, "'" + n); sh.set("B%d" % r, v); sh.setAlias("B%d" % r, n)
        sh.set("C%d" % r, "'" + st); sh.set("D%d" % r, "'" + src); sh.set("E%d" % r, "'" + desc)
        sh.setBackground("B%d" % r, COL[st]); sh.setBackground("C%d" % r, COL[st])
    r += 1
doc.recompute()


def prism(name, af_expr, h_expr, z_expr):
    o = doc.addObject("Part::Prism", name)
    o.Polygon = 6
    o.setExpression("Circumradius", "%s / 2 / cos(30 deg)" % af_expr)      # 꼭짓점이 ±X, 평평한 면이 ±Y
    o.setExpression("Height", h_expr)
    o.setExpression(".Placement.Base.z", z_expr)
    return o


def cyl(name, d_expr, h_expr, z_expr):
    o = doc.addObject("Part::Cylinder", name)
    o.setExpression("Radius", "%s / 2" % d_expr); o.setExpression("Height", h_expr); o.setExpression(".Placement.Base.z", z_expr)
    return o


hexh = prism("Body_Hex", "Params.body_hex_af", "Params.body_hex_h", "-Params.body_hex_h")
thr = cyl("Body_Thread", "Params.thread_od", "Params.thread_len", "0 mm")
bore = cyl("Body_Bore", "Params.bore_d", "Params.body_hex_h + Params.thread_len + 2 mm", "-Params.body_hex_h - 1 mm")
bu = doc.addObject("Part::MultiFuse", "Body_Solid0"); bu.Shapes = [hexh, thr]
body = doc.addObject("Part::Cut", "PG9_Body"); body.Base, body.Tool = bu, bore
body.Label = "[PG9] 몸통 (육각 머리 + 나사, 케이블 구멍은 Ø8 가정)"
nh = prism("Nut_Hex", "Params.nut_af", "Params.nut_h", "Params.wall_t")
nb = cyl("Nut_Bore", "Params.thread_od", "Params.nut_h + 2 mm", "Params.wall_t - 1 mm")
nut = doc.addObject("Part::Cut", "PG9_Nut"); nut.Base, nut.Tool = nh, nb
nut.Label = "[PG9] 안쪽 잠금 너트"
doc.recompute()
if App.GuiUp:
    for o in (hexh, thr, bore, bu, nh, nb):
        o.ViewObject.Visibility = False
    body.ViewObject.ShapeColor = (0.85, 0.85, 0.85); nut.ViewObject.ShapeColor = (0.30, 0.30, 0.35)
doc.saveAs(OUT)
print("DONE", OUT)
