# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — 1:1 외형 목업 (PROVISIONAL, 시험용) 생성 스크립트  (FreeCAD 1.1, FreeCADCmd 로 실행)

목적: 로봇팔의 실제 크기·외형·관절 배치·비율을 3D 프린트로 확인한다. 구동·방수·정밀 조립은 목적이 아니다.
원본 불변: assembly/arm-concept.FCStd, housing-mg90s/housing-mg90s.FCStd 는 읽기만 한다 (저장 안 함).
산출물 (OUT_ROOT 아래, 이미 있으면 중단 — 덮어쓰지 않는다):
  arm-mockup.FCStd   홈 자세 조립 모델(정적 복사본, 외부 링크 없음) + 출력 배치(Print_Layout) 그룹
  stl/*.stl          출력 방향으로 눕힌 부품별 STL (mm)
사용:  set MOCK_OUT=<출력 폴더> & FreeCADCmd build-mockup.py     (MOCK_OUT 생략 시 이 스크립트의 상위 mockup 폴더)

목업에서 하는 일 (기존 구조를 개선하지 않는다)
  - 하우징: housing-mg90s 의 Housing_Body(S1) 그대로 + 임시 탭(IF-01 v0, arm-concept 의 IF01_TabZone 박스와 같은 위치·크기)을 일체형으로 붙이고
    탭 볼트 구멍 Ø(fs_hole_d) 4개를 뚫는다. 서보 선반·뚜껑·글랜드·커플러는 만들지 않는다.
  - 링크·브릿지·브래킷: arm-concept 의 L0_BaseBracket, L1_Part, J2_PivotBridge, L2_Part, J3_PivotBridge, L3_Part 형상 그대로.
  - 임시 연결 부품: Ø6 더미 축 (Ø5.9 x 36, 하우징 참조 축 위치). 별도 지그는 만들지 않는다 (L1 이 받침 겸 지그).
"""
import math
import os
import sys

import FreeCAD as App
import Part

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:
    HERE = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\mockup\scripts"
OUT_ROOT = os.environ.get("MOCK_OUT") or os.path.normpath(os.path.join(HERE, ".."))
STL_DIR = os.path.join(OUT_ROOT, "stl")
FC_OUT = os.path.join(OUT_ROOT, "arm-mockup.FCStd")
REPORT = os.path.join(OUT_ROOT, "build-report.txt")
ARM = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\arm-concept.FCStd"
V = App.Vector

if os.path.exists(FC_OUT):
    raise RuntimeError("이미 목업 파일이 있습니다: %s (덮어쓰지 않습니다)" % FC_OUT)
os.makedirs(STL_DIR, exist_ok=True)
rep = open(REPORT, "w", encoding="utf-8")


def w(s=""):
    rep.write(s + "\n"); rep.flush()


src = App.openDocument(ARM)
P = src.Params
g = lambda a: P.get(a).Value
for a in ("j1_deg", "j2_deg", "j3_deg", "grip_deg"):
    P.set(a, "=0 deg")
src.recompute()
S_ = src.getObject
w("원본 arm-concept 홈 자세 (j1/j2/j3/grip = 0) 에서 읽음. fs_size = %s, lug_x0 %.1f lug_len %.1f lug_prot %.1f lug_t %.1f" % (
    App.getDocument("arm_std").Fastener.get("fs_size"), g("lug_x0"), g("lug_len"), g("lug_prot"), g("lug_t")))


def parent_part(o):
    return [p for p in src.Objects if p.TypeId == "App::Part" and o in p.Group][0]


def gshape(name):
    o = S_(name)
    sh = o.Shape.copy(); sh.Placement = o.getGlobalPlacement(); return sh


# ---------------------------------------------------------------- 하우징 목업 (하우징 좌표계: 출력축 = z_h)
body = S_("H2_Housing").LinkedObject.Shape.copy()
body.Placement = App.Placement()
tab_ids = ("P", "M")
tabs = []
for s in tab_ids:
    t = S_("IF01_TabZone_J2_%s" % s).Shape.copy()          # IF01_TabZone 는 하우징 프레임(H2_Interface) 안의 박스
    tabs.append(t)
hsg = body
for t in tabs:
    hsg = hsg.fuse(t)
hsg = hsg.removeSplitter()
hole_r = g("bolt_r")
z0, z1 = g("j2_z_tab") - g("lug_t") - 1.0, g("j2_z_tab") + 1.0
for xh in (g("bolt_xh1"), g("bolt_xh2")):
    for sy in (1, -1):
        hsg = hsg.cut(Part.makeCylinder(hole_r, z1 - z0, V(xh, sy * g("tab_yc"), z0), V(0, 0, 1)))
HSG_LOCAL = hsg
w("하우징 목업(국소): 부피 %.0f mm3, 유효 %s, 솔리드 %d, BoundBox %s" % (hsg.Volume, hsg.isValid(), len(hsg.Solids), hsg.BoundBox))


def housing_global(n):
    lnk = S_("H%d_Housing" % n)
    pl = parent_part(lnk).getGlobalPlacement().multiply(lnk.Placement).multiply(lnk.LinkedObject.Shape.Placement)
    s = HSG_LOCAL.copy(); s.Placement = pl
    return s, pl


SHAFT_D = 5.9
SHAFT_Z0, SHAFT_L = 17.9, 36.0          # 하우징 Ref_Shaft 와 같은 위치·길이 (z 17.9 ~ 53.9)
SHAFT_LOCAL = Part.makeCylinder(SHAFT_D / 2, SHAFT_L, V(0, 0, SHAFT_Z0), V(0, 0, 1))

# ---------------------------------------------------------------- 부품 정의
PARTS = {}      # key -> dict(shape(global), group, color, qty_note, orient=(axis, angle), pl=placement(for housings))
for n in (1, 2, 3, 4):
    sh, pl = housing_global(n)
    PARTS["H%d" % n] = dict(shape=sh, group="Priority" if n in (2, 3) else "Optional", color=(0.55, 0.65, 0.75),
                            sfile="housing_mock", orient=((0, 0, 1), 0), local=HSG_LOCAL, pl=pl)
    sh2 = SHAFT_LOCAL.copy(); sh2.Placement = pl
    PARTS["S%d" % n] = dict(shape=sh2, group="Priority" if n == 2 else "Optional", color=(0.85, 0.85, 0.30),
                            sfile="dummy_shaft_d5.9_l36", orient=((0, 0, 1), 0), local=SHAFT_LOCAL, pl=pl)
LINKS = {"L0": ("L0_BaseBracket", "Optional", (0.60, 0.50, 0.40), "L0_base_bracket", ((1, 0, 0), 180)),
         "L1": ("L1_Part", "Priority", (0.95, 0.78, 0.20), "L1_link", ((1, 0, 0), 180)),
         "P2": ("J2_PivotBridge", "Optional", (0.70, 0.45, 0.85), "J2_pivot_bridge", ((1, 0, 0), -90)),
         "L2": ("L2_Part", "Priority", (0.35, 0.65, 0.95), "L2_link", ((1, 0, 0), -90)),
         "P3": ("J3_PivotBridge", "Optional", (0.70, 0.45, 0.85), "J3_pivot_bridge", ((1, 0, 0), 90)),
         "L3": ("L3_Part", "Optional", (0.45, 0.85, 0.45), "L3_link", ((1, 0, 0), 90))}
for k, (name, grp, col, sfile, ori) in LINKS.items():
    sh = gshape(name)
    PARTS[k] = dict(shape=sh, group=grp, color=col, sfile=sfile, orient=ori, local=None, pl=None, srcname=name)
    w("%-3s %-16s 부피 %8.0f mm3 유효 %s 솔리드 %d" % (k, name, sh.Volume, sh.isValid(), len(sh.Solids)))

# ---------------------------------------------------------------- 조립 상태 검사 (홈 자세, 목업 부품끼리)
w("\n== 조립 검사 (홈 자세, 목업 부품)")


def common_vol(a, b):
    if not a.BoundBox.intersect(b.BoundBox):
        return 0.0
    return a.common(b).Volume


pairs = [("H2", "L1"), ("H2", "L2"), ("H2", "S2"), ("L1", "S2"), ("L2", "S2"), ("H3", "L2"), ("H3", "L1"), ("H2", "H3"),
         ("H3", "L3"), ("H4", "L3"), ("H1", "L0"), ("H1", "L1"), ("L3", "S3"), ("H3", "S3"), ("L1", "S1"), ("H1", "S1"), ("H4", "S4"),
         ("L2", "P3"), ("L1", "P2"), ("P2", "L2"), ("P3", "L3")]
w("부품 쌍 공통 부피 (>1 mm3 이면 겹침, 설계된 접촉은 0 에 가까움):")
bad = []
for a, b in pairs:
    v = common_vol(PARTS[a]["shape"], PARTS[b]["shape"])
    if v > 1.0:
        bad.append((a, b, round(v, 1)))
w("  겹침: %s" % (bad or "없음"))

# 볼트 통과·머리·너트 검사: 탭(하우징) ↔ 판(링크) 정렬
hsg_of = {"L1": "H2", "L2": "H3", "L3": "H4", "L0": "H1"}
zt = {"L1": g("j2_z_tab"), "L2": g("j3_z_tab"), "L3": g("j4_z_tab"), "L0": g("j1_z_tab")}
w("볼트 정렬: 탭 구멍을 지나는 Ø%.1f 볼트 축(길이 12, 탭 아래 3 mm 에서 판 위쪽까지)이 하우징·링크 어디와도 겹치지 않는가 (L0 는 J1 방향 규약이 달라 같은 식으로 검사)" % (2 * g("bolt_r") - 0.5))
for lk in ("L1", "L2", "L3", "L0"):
    hk = hsg_of[lk]
    pl = PARTS[hk]["pl"]
    zt_ = zt[lk]
    # 탭 안쪽(판 반대쪽) z_h 방향: stator_plate_side == 1 이면 판이 탭 위(+z_h), 아니면 아래
    # arm-concept 에서 stator_c = j?_z_tab + link_t/2 (판이 탭 위) 는 J2~J4. J1 은 별도 규약 (L0 pad)
    cnt_bad = 0
    for xh in (g("bolt_xh1"), g("bolt_xh2")):
        for sy in (1, -1):
            if lk == "L0":
                continue
            cyl = Part.makeCylinder(g("bolt_r") - 0.25, 12.0, V(xh, sy * g("tab_yc"), zt_ - g("lug_t") - 3.0), V(0, 0, 1))
            cyl.Placement = pl.multiply(cyl.Placement)
            v = common_vol(cyl, PARTS[hk]["shape"]) + common_vol(cyl, PARTS[lk]["shape"])
            if v > 0.5:
                cnt_bad += 1
    w("  %s <-> %s : 막힌 볼트 구멍 %d / 4" % (hk, lk, cnt_bad) + ("  (L0 는 검사 생략: J1 하우징 방향이 반대라 별도 확인 필요)" if lk == "L0" else ""))

# 더미 축: 하우징 보스 웹 구멍과 링크 허브 구멍을 지나는가 (겹침 없음 = 통과)
for hk, sk, lk in (("H2", "S2", "L2"), ("H3", "S3", "L3"), ("H1", "S1", "L1"), ("H4", "S4", None)):
    v1 = common_vol(PARTS[sk]["shape"], PARTS[hk]["shape"])
    v2 = common_vol(PARTS[sk]["shape"], PARTS[lk]["shape"]) if lk else 0.0
    w("  더미 축 %s: 하우징 %s 와 겹침 %.1f mm3, 링크 %s 와 겹침 %.1f mm3 (0 이면 구멍을 걸리지 않고 통과)" % (sk, hk, v1, lk, v2))

# ---------------------------------------------------------------- 문서 작성
doc = App.newDocument("arm_mockup")
grp = {k: doc.addObject("App::DocumentObjectGroup", "Group_" + k) for k in ("Priority", "Optional", "Print_Layout")}
grp["Priority"].Label = "우선 출력 (하우징 2 + L2 + L1(지그 겸 받침) + 더미 축)"
grp["Optional"].Label = "선택 출력 (전체 외형 확인용)"
grp["Print_Layout"].Label = "출력 배치 (눕힌 방향, 참고용)"
for k, d in PARTS.items():
    o = doc.addObject("Part::Feature", "M_" + k)
    o.Shape = d["shape"]
    o.Label = "[목업] %s" % k
    grp[d["group"]].addObject(o)
    if App.GuiUp:
        o.ViewObject.ShapeColor = d["color"]
        if k.startswith("H"):
            o.ViewObject.Transparency = 40
doc.recompute()


def oriented(d):
    """출력 방향으로 눕히고 z 최소를 0 으로, xy 는 중심을 원점 근처로."""
    if d["local"] is not None:
        s = d["local"].copy(); s.Placement = App.Placement()
        if d["sfile"].startswith("housing"):
            pass
    else:
        s = d["shape"].copy()
    axis, ang = d["orient"]
    if d["local"] is None and ang:
        s.rotate(V(0, 0, 0), V(*axis), ang)
    elif d["local"] is not None and ang:
        s.rotate(V(0, 0, 0), V(*axis), ang)
    bb = s.BoundBox
    s.translate(V(-bb.Center.x, -bb.Center.y, -bb.ZMin))
    return s


import MeshPart

STL_INFO = []
printed = {}
for k, d in PARTS.items():
    key = d["sfile"]
    if key in printed:
        continue
    s = oriented(d)
    printed[key] = s
    m = MeshPart.meshFromShape(Shape=s, LinearDeflection=0.04, AngularDeflection=0.25, Relative=False)
    fn = os.path.join(STL_DIR, key + ".stl")
    m.write(fn)
    bb = s.BoundBox
    STL_INFO.append((key, bb.XLength, bb.YLength, bb.ZLength, s.Volume, m.CountFacets, m.isSolid()))
w("\n== STL (%s)" % STL_DIR)
for key, x, y, z, vol, nf, solid in STL_INFO:
    w("  %-26s %6.1f x %6.1f x %6.1f mm  부피 %7.0f mm3 (PLA 100%% 상한 %.1f g)  삼각형 %d  닫힌 메시 %s" % (key, x, y, z, vol, vol * 1.24e-3, nf, solid))

# 출력 배치 (참고용): 한 줄로 늘어놓기
x_cursor = 0.0
for key, s in printed.items():
    c = s.copy(); bb = c.BoundBox
    c.translate(V(x_cursor - bb.XMin, 0, 0))
    x_cursor += bb.XLength + 12.0
    o = doc.addObject("Part::Feature", "PRT_" + key)
    o.Shape = c; o.Label = "[출력] " + key
    grp["Print_Layout"].addObject(o)
    if App.GuiUp:
        o.ViewObject.Visibility = False
doc.recompute()
doc.saveAs(FC_OUT)
w("\n저장: %s (객체 %d개)" % (FC_OUT, len(doc.Objects)))
rep.close()
print("DONE")
