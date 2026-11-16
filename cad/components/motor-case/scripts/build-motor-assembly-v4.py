# -*- coding: utf-8 -*-
"""
MG996R 조립 목업: 방수 하우징(motor-case) + 어댑터(shaft-adapter) + MG996R(STEP) + 혼 + 나사 + 베어링 + 오일씰 + Ø6 핀
FreeCAD 1.1, FreeCADCmd 로 실행. 새 파일 motor-case/version 4/motor-assembly-mockup-v4.FCStd 를 만든다 (있으면 중단). 원본은 읽기만 한다 (저장 안 함).

좌표 (하우징 좌표): 출력축 = Z 방향 (앞벽 Z=0 -> 뚜껑 Z=Depth), 축 중심 (ServoAxisX, 0).
서보 배치: 서보 아랫면(케이블 반대쪽 끝면)을 -X 쪽 안쪽 벽에 밀착, 출력축이 앞(-Z)을 향함.
  STEP(x,y,z) -> 하우징 (-x + tx, -z, -y + tz), tx = ServoAxisX - 10.45 (축 STEP x = -10.45), tz = z_plateau + 18.85
v4: motor-case-v4 + shaft-adapter-v4 (가운데 M3 나사는 어댑터 소켓 쪽에서 체결, 사용자 혼 핀 패턴 맞춤).
쌓임(앞 -> 뒤): 보스 끝 13 | 틈 0.3 | 어댑터 11.45 | 혼 원판 2.3 + 허브 3.2 (허브가 서보 쪽) | 서보 윗면 보스 2.0 | 서보 본체 37
"""
import math
import os

import FreeCAD as App
import Import
import Part

V = App.Vector
HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\geonhee\AllBlue\cad\components\motor-case\scripts"
BASE = os.path.normpath(os.path.join(HERE, ".."))
OUT = os.path.join(BASE, "version 4", "motor-assembly-mockup-v4.FCStd")
REPORT = os.path.join(BASE, "version 4", "motor-assembly-mockup-v4-report.txt")
STEP = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\references\MG996R\MG996R Servo Motor (1).step"
if os.path.exists(OUT):
    raise RuntimeError("이미 파일이 있습니다. 덮어쓰지 않습니다: " + OUT)
rep = open(REPORT, "w", encoding="utf-8")


def w(s=""):
    rep.write(s + "\n"); rep.flush()


mc = App.openDocument(os.path.join(BASE, "version 4", "motor-case-v4.FCStd"))
ad = App.openDocument(os.path.join(BASE, "version 4", "shaft-adapter-v4.FCStd"))
st = App.newDocument("stepsrc"); Import.insert(STEP, st.Name)
S = {o.Label: o.Shape for o in st.Objects if hasattr(o, "Shape") and o.Shape.Solids}
MP, AP = mc.Parameters, ad.Params
gm = lambda a: MP.get(a).Value
ga = lambda a: AP.get(a).Value
AX = gm("ServoAxisX")
Z_FRONT = ga("boss_end_z") + ga("brg_gap")                  # 어댑터 앞면 (13.3)
AD_T = ga("ad_t")                                           # 9.4
Z_HORN_FLAT = Z_FRONT + AD_T                                # 혼 평평한 면 (22.7)
Z_HUB_END = Z_HORN_FLAT + ga("horn_disc_t") + ga("horn_hub_h")   # 28.2 = 서보 보스 윗면
Z_PLATEAU = Z_HUB_END + 2.0                                 # 서보 윗면 평탄부 (30.2), 서보 보스 높이 2.0
TZ = Z_PLATEAU + 18.85
w("깊이 Depth=%.2f, 서보 윗면 평탄부 Z=%.2f, 서보 바닥 Z=%.2f (뚜껑 안쪽 Z=%.2f 와 틈 %.2f)" % (gm("Depth"), Z_PLATEAU, Z_PLATEAU + 37.0, gm("Depth"), gm("Depth") - Z_PLATEAU - 37.0))


def mat(R, t):
    return App.Matrix(R[0][0], R[0][1], R[0][2], t[0], R[1][0], R[1][1], R[1][2], t[1], R[2][0], R[2][1], R[2][2], t[2], 0, 0, 0, 1)


# 서보(STEP) -> 하우징: (x,y,z) -> (-x + tx, -z, -y + tz)
M_MOTOR = mat([[-1, 0, 0], [0, 0, -1], [0, -1, 0]], [AX - 10.45, 0, TZ])
M_SCREW = mat([[-1, 0, 0], [0, 0, -1], [0, -1, 0]], [AX - 10.45, 0, TZ + 0.5])   # 나사 머리가 혼 평면에 얹히게 0.5 이동


def horn_base():
    # 혼 로컬 (xh, yh, zh): 축 (8.017, 66.203), 평평한 면 yh = -18.15, 허브 끝 yh = -12.65 -> 하우징 (xh - 8.017 + AX, -(zh - 66.203), yh + 40.85)
    return mat([[1, 0, 0], [0, 0, -1], [0, 1, 0]], [AX - 8.017, 66.203, Z_HORN_FLAT + 18.15])


def rot_about_axis(deg):
    return App.Placement(V(), App.Rotation(V(0, 0, 1), deg), V(AX, 0, 0)).toMatrix()


# --- 혼 스플라인 위상 찾기: 축 스플라인과 겹침 최소
shaft_h = S["Output Shaft"].transformed(M_MOTOR)
best = None
d = 0.0
while d < 14.4 + 1e-9:
    hh = S["Servo Horns(Circular Horn)"].transformed(rot_about_axis(d).multiply(horn_base()))
    v = hh.common(shaft_h).Volume
    if best is None or v < best[1]:
        best = (d, v)
    d += 0.3
w("혼 스플라인 위상: 회전 %.1f도에서 축과 겹침 최소 %.3f mm3 (25T, 피치 14.4도)" % best)
DELTA = best[0]
M_HORN = rot_about_axis(DELTA).multiply(horn_base())
# 혼 구멍(R7.0 기준 구멍)의 각도 -> 어댑터 핀 위상
rel = (1.052 - 8.017, 65.496 - 66.203)                      # 혼 로컬 구멍 (xh, zh) 상대
ang = math.degrees(math.atan2(-rel[1], rel[0])) + DELTA
EPS = ang % 90.0
w("혼 R7.0 구멍 각도 %.2f도 -> 어댑터를 %.2f도 회전해 핀을 맞춤 (구멍 패턴은 90도·좌우 대칭)" % (ang, EPS))

# --- 새 문서
doc = App.newDocument("motor_assembly_mockup_v4")
PARTS = {}


def add(name, label, shape, color, tr=0):
    o = doc.addObject("Part::Feature", name)
    o.Shape = shape; o.Label = label
    PARTS[name] = shape
    if App.GuiUp:
        o.ViewObject.ShapeColor = color; o.ViewObject.Transparency = tr
    return o


HB, HL = mc.Housing_Body.Shape.copy(), mc.Housing_Lid.Shape.copy()
add("Housing_Body", "[하우징] 본체", HB, (0.62, 0.66, 0.70), 60)
add("Housing_Lid", "[하우징] 뚜껑", HL, (0.35, 0.55, 0.90), 55)
ADS = ad.getObject("Adapter").Shape.copy()
P_AD = App.Placement(V(AX, 0, Z_FRONT), App.Rotation(V(0, 0, 1), EPS))
ADS = ADS.transformed(P_AD.toMatrix())
add("Adapter", "[어댑터]", ADS, (0.20, 0.50, 0.95))
horn_s = S["Servo Horns(Circular Horn)"].transformed(M_HORN)
for i in range(1, 13):
    pb = ad.getObject("Ad_Pin%02d" % i).Placement.Base
    wp = P_AD.multVec(V(pb.x, pb.y, 0))
    horn_s = horn_s.cut(Part.makeCylinder(ga("pin_d") / 2 + 0.1, ga("horn_disc_t") + 0.4, V(wp.x, wp.y, Z_HORN_FLAT - 0.2), V(0, 0, 1)))
w("혼: 어댑터 핀 12개 위치에 구멍(Ø%.2f) 추가 — 사용자 실제 혼 핀 패턴(줄 간격·피치 +0.15) 반영, STEP 혼의 원래 구멍과는 약간 다름" % (ga("pin_d") + 0.2))
add("Horn", "[서보 혼] 원형 (+ 사용자 혼 패턴 맞춤 구멍)", horn_s, (0.80, 0.80, 0.80), 15)
Z_HS = Z_FRONT + ga("sock_depth")                      # 소켓 바닥 = 나사 머리 아랫면
scr = Part.makeCylinder(ga("scr_head_d") / 2, ga("scr_head_h"), V(AX, 0, Z_HS - ga("scr_head_h")), V(0, 0, 1)).fuse(
    Part.makeCylinder(1.45, Z_HUB_END - Z_HS, V(AX, 0, Z_HS), V(0, 0, 1)))
w("나사: 머리 아랫면 Z=%.2f (소켓 바닥), 혼 허브 끝 Z=%.2f 까지 %.2f mm 모델링 (축 나사산 속은 생략)." % (Z_HS, Z_HUB_END, Z_HUB_END - Z_HS))
Z_TIP_OLD = Z_HORN_FLAT_OLD = None
w("  서보 동봉 나사(몸통 6.15 mm)는 원래 머리가 혼 면에 얹혀 끝이 혼 허브 끝보다 0.65 mm 더 들어갔음. 이제 머리가 어댑터 소켓 바닥(혼 면보다 %.2f mm 위)에 앉으므로 같은 위치까지 닿으려면 몸통 >= %.2f mm -> M3x10 (끝이 약 1 mm 더 깊이 물림). 나사산 깊이가 충분하면 M3x12 도 가능, 서보 축 탭 깊이는 실물 확인 필요." % (Z_HORN_FLAT - Z_HS, Z_HUB_END + 0.65 - Z_HS))
add("Screw_M3", "[M3 나사] 가운데 체결 (소켓 쪽, M3x10 가정)", scr, (0.25, 0.25, 0.25))
add("Motor_Case_Bottom", "[MG996R] 케이스 바닥", S["Case"].transformed(M_MOTOR), (0.30, 0.35, 0.50))
add("Motor_Case_Middle", "[MG996R] 케이스 중간", S["Case001"].transformed(M_MOTOR), (0.55, 0.55, 0.58))
# 플랜지(귀)는 톱으로 제거했으므로 STEP 의 |x| > 20.47 부분(귀)을 잘라낸다 (본체 끝면 x = ±20.45)
case_top = S["Case002"].common(Part.makeBox(2 * 20.47, 80, 80, V(-20.47, -40, -40)))
w("플랜지 제거 반영: Case002 부피 %.1f -> %.1f mm3 (귀 제거)" % (S["Case002"].Volume, case_top.Volume))
add("Motor_Case_Top", "[MG996R] 케이스 윗부분 (플랜지 제거)", case_top.transformed(M_MOTOR), (0.35, 0.55, 0.35))
add("Motor_Shaft", "[MG996R] 출력축", S["Output Shaft"].transformed(M_MOTOR), (0.95, 0.80, 0.25))
sleeves = [k for k in S if k.startswith("Rubber Wire Cable Sleeve")]
for i, k in enumerate(sleeves):
    add("Motor_Cable%d" % i, "[MG996R] 케이블 슬리브/전선 %d" % i, S[k].transformed(M_MOTOR), (0.10, 0.45, 0.10))
# 베어링 626ZZ (Ø19.03 x 6, 안지름 6), 오일씰 (Ø16 x 5, 안지름 6), Ø6 핀 (길이 36)
brg = Part.makeCylinder(19.03 / 2, 6.0, V(AX, 0, 7.0), V(0, 0, 1)).cut(Part.makeCylinder(3.0, 6.0, V(AX, 0, 7.0), V(0, 0, 1)))
add("Bearing_626ZZ", "[참조] 베어링 626ZZ (외경 19.03 실측)", brg, (0.9, 0.9, 0.4))
seal = Part.makeCylinder(8.0, 5.0, V(AX, 0, 0.0), V(0, 0, 1)).cut(Part.makeCylinder(3.0, 5.0, V(AX, 0, 0.0), V(0, 0, 1)))
add("OilSeal", "[참조] 오일씰 TC 6x16x5", seal, (0.85, 0.2, 0.2))
PIN_OUT = 22.5                                           # 하우징 앞면에서 핀이 나와야 하는 길이 (arm-mg996r pin_out)
Z_PIN0 = Z_FRONT + ga("sock_depth") - ga("scr_head_h")   # 핀 안쪽 끝 (나사 머리 위)
pin6 = Part.makeCylinder(3.0, Z_PIN0 + PIN_OUT, V(AX, 0, -PIN_OUT), V(0, 0, 1))
w("핀: Ø6 x %.1f mm (앞면 밖으로 %.1f, 안쪽 끝은 나사 머리 위 Z=%.2f)" % (Z_PIN0 + PIN_OUT, PIN_OUT, Z_PIN0))
add("Pin6", "[참조] Ø6 핀 (길이 %.0f, 나사 머리 위까지)" % round(Z_PIN0 + PIN_OUT), pin6, (0.95, 0.85, 0.35))
# PG9 글랜드 (pg9-ref.FCStd): 로컬 +Z(안쪽) -> 하우징 -X, 벽 바깥면 X = Width/2, 구멍 중심 Z = PG9StartFromFront + 반지름
pg = App.openDocument(os.path.join(BASE, "pg9-ref.FCStd"))
ga_pg = lambda a: pg.Params.get(a).Value
# v4: PG9 는 −X 벽 (모터 아랫면 쪽 벽, 모터는 Z 26 이후라 그 앞 빈 곳). 로컬 +Z(안쪽) -> 하우징 +X, 벽 바깥면 X = -Width/2
M_PG9 = App.Matrix(0, 0, 1, -gm("Width") / 2, 0, 1, 0, 0, -1, 0, 0, gm("PG9StartFromFront") + gm("PG9HoleDiameter") / 2, 0, 0, 0, 1)
add("PG9_Body", "[PG9] 몸통 (실측 반영, 돔 너트·오링 제외)", pg.getObject("PG9_Body").Shape.transformed(M_PG9), (0.85, 0.85, 0.85))
add("PG9_Nut", "[PG9] 안쪽 잠금 너트 (실측)", pg.getObject("PG9_Nut").Shape.transformed(M_PG9), (0.15, 0.15, 0.20))
doc.recompute()


def common(a, b):
    A, B = PARTS[a], PARTS[b]
    if not A.BoundBox.intersect(B.BoundBox):
        return 0.0
    return A.common(B).Volume


def dist(a, b):
    return PARTS[a].distToShape(PARTS[b])[0]


w("\n== 겹침(공통 부피 mm3)과 최소 거리(mm)")
HOUS = ("Housing_Body", "Housing_Lid")
MOT = ("Motor_Case_Bottom", "Motor_Case_Middle", "Motor_Case_Top", "Motor_Shaft")
for m in MOT:
    w("  %-20s vs 하우징: 겹침 %.3f, 최소 거리 %.3f" % (m, sum(common(m, h) for h in HOUS), min(dist(m, h) for h in HOUS)))
for n in ("Horn", "Adapter", "Screw_M3", "Pin6", "Bearing_626ZZ", "OilSeal"):
    w("  %-20s vs 하우징: 겹침 %.3f, 최소 거리 %.3f" % (n, sum(common(n, h) for h in HOUS), min(dist(n, h) for h in HOUS)))
pairs = [("Horn", "Motor_Shaft"), ("Horn", "Motor_Case_Top"), ("Horn", "Adapter"), ("Adapter", "Bearing_626ZZ"), ("Adapter", "Pin6"), ("Adapter", "Screw_M3"),
         ("Screw_M3", "Horn"), ("Screw_M3", "Motor_Shaft"), ("Pin6", "Bearing_626ZZ"), ("Pin6", "OilSeal"), ("Bearing_626ZZ", "OilSeal"), ("Motor_Shaft", "Motor_Case_Top")]
for a, b in pairs:
    w("  %-14s vs %-18s: 겹침 %.3f, 최소 거리 %.3f" % (a, b, common(a, b), dist(a, b)))
# 어댑터 핀 12 개 vs 혼 구멍: 어댑터 몸통 vs 혼 제외, 핀은 별도 객체가 아니라 어댑터 일부이므로 어댑터-혼 겹침으로 확인
w("  (어댑터-혼 겹침 0 이면 핀 12개가 혼 구멍 안에 막힘 없이 들어간 것)")
# 케이블 위치 vs PG9
w("\n== PG9 글랜드 (하우징 내부 폭 X %.2f, 높이 Y %.2f)" % (gm("Width") - gm("LeftWallThickness") - gm("RightWallThickness"), gm("Height") - gm("TopWallThickness") - gm("BottomWallThickness")))
nb_ = PARTS["PG9_Nut"].BoundBox
w("  너트 범위: X %.2f ~ %.2f, Y %.2f ~ %.2f, Z %.2f ~ %.2f" % (nb_.XMin, nb_.XMax, nb_.YMin, nb_.YMax, nb_.ZMin, nb_.ZMax))
for n in ("PG9_Body", "PG9_Nut"):
    w("  %-9s vs 하우징: 겹침 %.3f, 최소 거리 %.3f" % (n, sum(common(n, h) for h in HOUS), min(dist(n, h) for h in HOUS)))
    w("  %-9s vs 서보(본체·축·케이블) 최소 거리 %.3f, vs 혼·어댑터·나사 %.3f" % (n, min(dist(n, m) for m in MOT + tuple(k for k in PARTS if k.startswith("Motor_Cable"))), min(dist(n, m) for m in ("Horn", "Adapter", "Screw_M3"))))
# 너트를 돌려 끼울 때 모서리가 쓰는 공간: 글랜드 축(X 방향) 둘레 반지름 = 너트 대각/2, 벽 안쪽 면에서 안쪽으로 너트 높이 + 6 mm 구간
xw = -(gm("Width") / 2 - gm("LeftWallThickness"))      # −X 벽 안쪽 면
zc_ = gm("PG9StartFromFront") + gm("PG9HoleDiameter") / 2
r_sw = ga_pg("nut_af_corner") / 2
x_sw0 = xw + ga_pg("thread_inside") + ga_pg("nut_h")      # 너트를 나사 끝에서 시작할 때 너트의 안쪽 면 위치
sweep = Part.makeCylinder(r_sw, x_sw0 - xw, V(xw, 0, zc_), V(1, 0, 0))
w("  너트 회전·이동 공간 (나사 끝에서 시작해 벽까지, 반지름 %.2f, X %.2f ~ %.2f, 중심 Z %.2f):" % (r_sw, xw, x_sw0, zc_))
w("    vs 하우징 본체: 겹침 %.3f mm3, 최소 거리 %.3f" % (sweep.common(PARTS["Housing_Body"]).Volume, sweep.distToShape(PARTS["Housing_Body"])[0]))
mots = [PARTS[k] for k in PARTS if k.startswith("Motor_") or k in ("Horn", "Adapter", "Screw_M3")]
w("    vs 서보·혼·어댑터·나사: 겹침 %.3f mm3, 최소 거리 %.3f" % (sum(sweep.common(m).Volume for m in mots), min(sweep.distToShape(m)[0] for m in mots)))
cab = [PARTS[k] for k in PARTS if k.startswith("Motor_Cable")]
bb = Part.makeCompound(cab).BoundBox
w("\n케이블/슬리브: X %.2f ~ %.2f, Z %.2f ~ %.2f, Y %.2f ~ %.2f (PG9 구멍 Z %.2f ~ %.2f, 옆벽 안쪽 X = %.2f)" % (
    bb.XMin, bb.XMax, bb.ZMin, bb.ZMax, bb.YMin, bb.YMax, gm("PG9StartFromFront"), gm("PG9StartFromFront") + gm("PG9HoleDiameter"), -(gm("Width") / 2 - gm("LeftWallThickness"))))
cyc = Part.makeCompound([PARTS[m] for m in MOT]).BoundBox
w("서보 본체: X %.2f ~ %.2f, Y %.2f ~ %.2f, Z %.2f ~ %.2f" % (cyc.XMin, cyc.XMax, cyc.YMin, cyc.YMax, cyc.ZMin, cyc.ZMax))
w("서보 둥근 테두리(Ø21.64)가 내부 Y ±%.2f 안에 들어가는가: 서보 Y 범위 ±%.2f" % ((gm("Height") - gm("TopWallThickness") - gm("BottomWallThickness")) / 2, max(abs(cyc.YMin), abs(cyc.YMax))))

# 단면 보기용 복사본 (y <= 0 반쪽), 기본 숨김
box = Part.makeBox(200, 100, 300, V(-100, -100, -100))   # y -100..0
gsec = doc.addObject("App::DocumentObjectGroup", "Section_View"); gsec.Label = "단면 보기 (Y ≤ 0 반쪽)"
for k, shp in list(PARTS.items()):
    if k.startswith("Motor_Cable"):
        continue
    s = doc.addObject("Part::Feature", "Sec_" + k)
    s.Shape = shp.common(box); s.Label = "[단면] " + k
    gsec.addObject(s)
    if App.GuiUp:
        o = doc.getObject(k)
        s.ViewObject.ShapeColor = o.ViewObject.ShapeColor; s.ViewObject.Transparency = o.ViewObject.Transparency; s.ViewObject.Visibility = False
doc.recompute()
doc.saveAs(OUT)
w("\n저장: " + OUT)
rep.close()
print("DONE")
