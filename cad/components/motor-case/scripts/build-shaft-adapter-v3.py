# -*- coding: utf-8 -*-
"""
MG996R 원형 서보 혼 <-> Ø6 핀 어댑터 (FreeCAD 1.1, FreeCADCmd 로 실행)  — 새 파일 motor-case/shaft-adapter.FCStd 를 만든다 (이미 있으면 중단).

구조 (한 부품, 3D 프린트)
  앞면(z = 0)   : Ø6 핀 소켓 (blind, 깊이 sock_depth). 핀은 순간접착으로 고정.
  뒷면(z = ad_t): 서보 혼의 평평한 원판 면에 닿는다. 가운데에 혼-서보 체결 M3 나사 머리가 들어가는 홈(recess).
                  혼 체결 구멍 12개(Ø1.5)에 들어가는 일체형 핀 12개 (Ø1.3).
좌표: 어댑터 로컬 z 축 = 서보 출력축 방향의 반대(앞 -> 뒤). 앞면 z = 0 (베어링 쪽), 뒷면 z = ad_t (혼 쪽). 핀은 +z 로 나온다.
값: 혼·나사 머리·구멍 좌표는 MG996R STEP 측정값 (references/MG996R/MG996R-dimensions.md), 나머지는 ASSUMED. 하우징은 수정하지 않는다.
"""
import os

import FreeCAD as App

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\geonhee\AllBlue\cad\components\motor-case\scripts"
OUT = os.path.normpath(os.path.join(HERE, "..", "shaft-adapter.FCStd"))
if os.path.exists(OUT):
    raise RuntimeError("이미 파일이 있습니다. 덮어쓰지 않습니다: " + OUT)

STATUS = {"GIVEN": (0.80, 0.88, 1.00), "MEASURED": (0.80, 1.00, 0.80), "CALC": (0.88, 0.88, 0.88), "ASSUMED": (1.00, 0.95, 0.65), "TBD": (1.00, 0.78, 0.78)}
doc = App.newDocument("shaft_adapter")
sh = doc.addObject("Spreadsheet::Sheet", "Params")
sh.Label = "Params"
for c, t in zip("ABCDE", ("이름", "값", "상태", "출처", "설명")):
    sh.set(c + "1", "'" + t); sh.setStyle(c + "1", "bold")

ROWS = [
    ("--- 서보 혼 (MG996R 원형 혼, STEP 측정) ---",),
    ("horn_d", "=20 mm", "MEASURED", "MG996R-dimensions.md §7", "혼 원판 지름"),
    ("horn_disc_t", "=2.3 mm", "MEASURED", "〃", "혼 원판 두께"),
    ("horn_hub_d", "=8.8 mm", "MEASURED", "〃", "혼 허브 지름 (허브는 서보 쪽을 향함, 어댑터와 닿지 않음)"),
    ("horn_hub_h", "=3.2 mm", "MEASURED", "〃", "혼 허브 높이"),
    ("horn_hole_d", "=1.5 mm", "MEASURED", "〃", "혼 체결 구멍 지름 (12개)"),
    ("horn_center_d", "=3.0 mm", "MEASURED", "〃", "혼 중앙 구멍 지름"),
    ("scr_head_d", "=5.6 mm", "MEASURED", "STEP 의 M3 팬헤드 나사", "서보 동봉 M3 나사 머리 지름 (혼 앞면에 튀어나옴)"),
    ("scr_head_h", "=1.4 mm", "MEASURED", "〃", "나사 머리 높이"),
    ("--- 핀 (Ø6) ---",),
    ("shaft_d", "=6 mm", "ASSUMED", "arm-std 와 같은 값", "Ø6 핀 지름 (실측 필요)"),
    ("sock_clr", "=0.2 mm", "ASSUMED", "FDM 구멍 수축 + 접착제 틈", "핀 소켓 지름 여유"),
    ("sock_depth", "=6 mm", "ASSUMED", "A", "핀 소켓 깊이 (핀 지름 1배)"),
    ("--- 어댑터 ---",),
    ("ad_od", "=19 mm", "ASSUMED", "A", "어댑터 지름 (하우징 내부 폭 21 - 여유, 혼 Ø20 보다 작게)"),
    ("recess_d", "=scr_head_d + 0.8 mm", "CALC", "A", "나사 머리 홈 지름 (머리 + 0.8)"),
    ("recess_depth", "=scr_head_h + 0.4 mm", "CALC", "A", "나사 머리 홈 깊이 (머리 + 0.4). 이 홈 때문에 뒷면이 완전한 평면이 아님"),
    ("web_min", "=1.6 mm", "ASSUMED", "arm-std prt_wall_min", "소켓 바닥 ~ 홈 바닥 사이 최소 벽"),
    ("ad_t", "=sock_depth + web_min + recess_depth", "CALC", "A", "어댑터 두께 (앞면 ~ 혼과 닿는 뒷면)"),
    ("pin_d", "=horn_hole_d - 0.2 mm", "ASSUMED", "FDM 여유", "일체형 혼 핀 지름 (구멍 Ø1.5 에 한쪽 0.1 여유)"),
    ("pin_len", "=2.5 mm", "ASSUMED", "A", "핀 길이 (혼 원판 2.3 + 0.2). 서보 윗면 보스와 닿지 않게 짧게"),
    ("pin_embed", "=0.6 mm", "ASSUMED", "A", "핀이 어댑터 몸통 안으로 겹치는 길이 (붙기 위한 겹침)"),
    ("--- 하우징 맞춤 (참고, motor-case 는 수정하지 않음) ---",),
    ("brg_gap", "=0.3 mm", "ASSUMED", "A", "어댑터 앞면과 하우징 보스 끝(정지 부품) 사이 틈"),
    ("boss_end_z", "=13 mm", "MEASURED", "motor-case BossTotalLength", "하우징 보스 끝(베어링 안쪽) 면 Z"),
    ("servo_below", "=7.5 mm", "CALC", "STEP", "혼 뒷면에서 서보 윗면 평탄부까지 (혼 원판 2.3 + 허브 3.2 + 서보 보스 2.0)"),
    ("servo_h", "=37 mm", "MEASURED", "MG996R 도면", "서보 본체 높이 (윗면 평탄부 ~ 바닥)"),
    ("lid_margin", "=1 mm", "ASSUMED", "A", "서보 바닥 ~ 뚜껑 안쪽 여유"),
    ("need_depth", "=boss_end_z + brg_gap + ad_t + servo_below + servo_h + lid_margin", "CALC", "A", "이 배치에 필요한 하우징 내부 깊이 (Z 끝) — 현재 motor-case 는 52.5"),
]
r = 2
for row in ROWS:
    if len(row) == 1:
        sh.set("A%d" % r, "'" + row[0]); sh.setStyle("A%d" % r, "bold")
    else:
        n, v, st, src, desc = row
        sh.set("A%d" % r, "'" + n); sh.set("B%d" % r, v); sh.setAlias("B%d" % r, n)
        sh.set("C%d" % r, "'" + st); sh.set("D%d" % r, "'" + src); sh.set("E%d" % r, "'" + desc)
        sh.setBackground("B%d" % r, STATUS[st]); sh.setBackground("C%d" % r, STATUS[st])
    r += 1
# 혼 구멍 12 개: 극좌표 (혼 STEP 측정값에서 그룹 축 기준으로 정리, 90도 대칭·좌우 대칭이라 혼을 뒤집어 끼워도 같은 패턴)
HOLES = [(7.0, 0), (7.615, 23.2), (7.615, -23.2), (7.0, 90), (7.615, 113.2), (7.615, 66.8),
         (7.0, 180), (7.615, 203.2), (7.615, 156.8), (7.0, 270), (7.615, 293.2), (7.615, 246.8)]
sh.set("A%d" % r, "'--- 혼 체결 구멍 12개 (혼 중심 기준 극좌표, 상태 MEASURED) ---"); sh.setStyle("A%d" % r, "bold"); r += 1
for i, (rad, ang) in enumerate(HOLES, 1):
    sh.set("A%d" % r, "'hole%02d" % i); sh.set("B%d" % r, "=%.3f mm" % rad); sh.setAlias("B%d" % r, "hr%02d" % i)
    sh.set("C%d" % r, "=%.1f deg" % ang); sh.setAlias("C%d" % r, "ha%02d" % i)
    sh.set("D%d" % r, "'MEASURED"); sh.set("E%d" % r, "'반지름(B), 각도(C)")
    r += 1
doc.recompute()

COL_AD, COL_REF = (0.35, 0.65, 0.95), (0.8, 0.8, 0.8)


def cyl(name, rad, h, x="0 mm", y="0 mm", z="0 mm", ref=False):
    o = doc.addObject("Part::Cylinder", name)
    o.setExpression("Radius", rad)
    o.setExpression("Height", h)
    o.setExpression(".Placement.Base.x", x); o.setExpression(".Placement.Base.y", y); o.setExpression(".Placement.Base.z", z)
    return o


disc = cyl("Ad_Disc", "Params.ad_od / 2", "Params.ad_t")
sock = cyl("Ad_Socket", "(Params.shaft_d + Params.sock_clr) / 2", "Params.sock_depth + 1 mm", z="-1 mm")
rec = cyl("Ad_Recess", "Params.recess_d / 2", "Params.recess_depth + 1 mm", z="Params.ad_t - Params.recess_depth")
tools = doc.addObject("Part::MultiFuse", "Ad_Tools"); tools.Shapes = [sock, rec]
body = doc.addObject("Part::Cut", "Ad_Body"); body.Base, body.Tool = disc, tools
pins = []
for i in range(1, 13):
    pins.append(cyl("Ad_Pin%02d" % i, "Params.pin_d / 2", "Params.pin_len + Params.pin_embed",
                    x="Params.hr%02d * cos(Params.ha%02d)" % (i, i), y="Params.hr%02d * sin(Params.ha%02d)" % (i, i),
                    z="Params.ad_t - Params.pin_embed"))
final = doc.addObject("Part::MultiFuse", "Adapter"); final.Shapes = [body] + pins
final.Label = "[어댑터] 혼-Ø6 핀 어댑터 (PROVISIONAL)"
doc.recompute()
# ---- 참조 형상 (검사용, 숨김): 혼, 나사 머리, Ø6 핀
horn_disc = cyl("Ref_HornDisc", "Params.horn_d / 2", "Params.horn_disc_t", z="Params.ad_t")
horn_hub = cyl("Ref_HornHub", "Params.horn_hub_d / 2", "Params.horn_hub_h", z="Params.ad_t + Params.horn_disc_t")
hc = cyl("Ref_HornCenterHole", "Params.horn_center_d / 2", "Params.horn_disc_t + Params.horn_hub_h + 2 mm", z="Params.ad_t - 1 mm")
hh = []
for i in range(1, 13):
    hh.append(cyl("Ref_HornHole%02d" % i, "Params.horn_hole_d / 2", "Params.horn_disc_t + 2 mm",
                  x="Params.hr%02d * cos(Params.ha%02d)" % (i, i), y="Params.hr%02d * sin(Params.ha%02d)" % (i, i), z="Params.ad_t - 1 mm"))
hf = doc.addObject("Part::MultiFuse", "Ref_HornHoles"); hf.Shapes = [hc] + hh
hu = doc.addObject("Part::MultiFuse", "Ref_HornSolid0"); hu.Shapes = [horn_disc, horn_hub]
horn = doc.addObject("Part::Cut", "Ref_Horn"); horn.Base, horn.Tool = hu, hf
horn.Label = "[참조] 원형 서보 혼 (스플라인 구멍 생략)"
scr = cyl("Ref_ScrewHead", "Params.scr_head_d / 2", "Params.scr_head_h", z="Params.ad_t - Params.scr_head_h")
pin6 = cyl("Ref_Pin6", "Params.shaft_d / 2", "30 mm", z="Params.sock_depth - 30 mm")
pin6.Label = "[참조] Ø6 핀 (소켓 바닥까지 삽입)"
doc.recompute()
if App.GuiUp:
    import FreeCADGui as Gui
    for o in [disc, sock, rec, tools, body] + pins + [horn_disc, horn_hub, hc, hf, hu] + hh:
        o.ViewObject.Visibility = False
    final.ViewObject.ShapeColor = COL_AD
    for o, c in ((horn, (0.85, 0.85, 0.85)), (scr, (0.3, 0.3, 0.3)), (pin6, (0.9, 0.8, 0.3))):
        o.ViewObject.ShapeColor = c
    horn.ViewObject.Transparency = 50
doc.saveAs(OUT)
print("DONE", OUT)
