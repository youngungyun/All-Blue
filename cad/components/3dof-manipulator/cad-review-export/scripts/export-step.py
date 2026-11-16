# -*- coding: utf-8 -*-
"""
전달용 패키지(cad-review-export) 생성 스크립트 — 파일 Export·정리만 한다 (형상 수정·설계 변경 없음)  (FreeCAD 1.1, FreeCADCmd)

읽기만 하는 원본: assembly/arm-concept.FCStd, housing-mg90s/housing-mg90s.FCStd (저장 안 함, 홈 자세 j1=j2=j3=grip=0 에서 읽음)
만드는 것 (OUT 아래):
  assembly/arm-assembly.step        전체 조립 (홈 자세, 부품별 솔리드 + ASCII 이름)
  assembly/part-list.csv            조립 안의 인스턴스 목록 (이름, 부품 파일, 홈 자세 변환 행렬)
  parts/*.step                      부품별 STEP (각 부품의 국소 좌표계)
  stl/, source/, docs/              목업 STL, FreeCAD 원본(상대 경로 구조 유지), 문서 사본
  expected.json                     재검증용 기대값 (부피·무게중심·BoundBox)
사용:  set CRE_OUT=<출력 폴더> & FreeCADCmd export-step.py     (생략 시 이 스크립트의 상위 폴더)
이미 assembly/arm-assembly.step 이 있으면 중단한다 (덮어쓰지 않는다).
"""
import csv
import json
import math
import os
import shutil

import FreeCAD as App
import Import
import Part

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:
    HERE = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\cad-review-export\scripts"
BASE = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator"
OUT = os.environ.get("CRE_OUT") or os.path.normpath(os.path.join(HERE, ".."))
ARM = os.path.join(BASE, "assembly", "arm-concept.FCStd")
V = App.Vector

if os.path.exists(os.path.join(OUT, "assembly", "arm-assembly.step")):
    raise RuntimeError("이미 내보낸 파일이 있습니다. 덮어쓰지 않습니다: " + OUT)
for d in ("assembly", "parts", "stl", "source", "docs"):
    os.makedirs(os.path.join(OUT, d), exist_ok=True)

src = App.openDocument(ARM)
P = src.Params
g = lambda a: P.get(a).Value
for a in ("j1_deg", "j2_deg", "j3_deg", "grip_deg"):
    P.set(a, "=0 deg")
src.recompute()
S_ = src.getObject
hdoc = App.getDocument("housing_mg90s")
log = open(os.path.join(OUT, "export-log.txt"), "w", encoding="utf-8")


def w(s=""):
    log.write(s + "\n"); log.flush()


def parent_part(o):
    return [p for p in src.Objects if p.TypeId == "App::Part" and o in p.Group][0]


def local_and_gp(objname):
    """(국소 형상(Placement 제거), 홈 자세 전역 Placement)"""
    o = S_(objname)
    if o.TypeId == "App::Link":
        sh = o.LinkedObject.Shape.copy()
        gp = parent_part(o).getGlobalPlacement().multiply(o.Placement).multiply(o.LinkedObject.Shape.Placement)
    else:
        sh = o.Shape.copy()
        gp = o.getGlobalPlacement()
    sh.Placement = App.Placement()
    return sh, gp


# ------------------------------------------------------------------ 부품 정의 (파일 이름 -> 국소 형상, 설명)
# 국소 좌표계: 링크·브릿지·그리퍼는 해당 관절 프레임(App::Part), 하우징은 하우징 좌표(z_h = 출력축), L0 는 팔 기준(Arm_Assembly) 프레임
PART_DEFS = {}   # file -> dict(shape, desc, frame)
body = S_("H2_Housing").LinkedObject.Shape.copy(); body.Placement = App.Placement()
PART_DEFS["housing_S1_original"] = dict(
    shape=body, frame="하우징 좌표 (z_h = 출력축, 림 z_h = -17, 보스 끝 z_h = +35.4, 긴 쪽 +x_h)",
    desc="housing-mg90s.FCStd 의 Housing_Body (S1 원본, 탭 없음, 뚜껑·글랜드·서보 선반 없음) — PROVISIONAL")

# 목업 하우징 = S1 + 임시 탭(IF-01 v0) + 탭 볼트 구멍 4개 (mockup/scripts/build-mockup.py 와 같은 방법)
tabs_local = [S_("IF01_TabZone_J2_%s" % s).Shape.copy() for s in ("P", "M")]   # 하우징 좌표 안의 박스 (Placement 포함)
hsg = body
for t in tabs_local:
    hsg = hsg.fuse(t)
hsg = hsg.removeSplitter()
z0, z1 = g("j2_z_tab") - g("lug_t") - 1.0, g("j2_z_tab") + 1.0
for xh in (g("bolt_xh1"), g("bolt_xh2")):
    for sy in (1, -1):
        hsg = hsg.cut(Part.makeCylinder(g("bolt_r"), z1 - z0, V(xh, sy * g("tab_yc"), z0), V(0, 0, 1)))
PART_DEFS["housing_mock_with_temp_tabs"] = dict(
    shape=hsg, frame="하우징 좌표 (housing_S1_original 과 같은 좌표)",
    desc="목업용: S1 + 임시 탭 2개(IF-01 v0, 원본 하우징에 없음) + 탭 볼트 구멍 Ø%.1f x 4. 3D 프린트 목업(mockup/stl/housing_mock.stl)과 같은 형상" % (2 * g("bolt_r")))

for name, file, desc in (("L0_BaseBracket", "L0_base_bracket", "본체 브래킷 (J1 고정부, 베이스 판 + 다리 + 탭 패드 + J1 수동 피벗 팔)"),
                         ("L1_Part", "L1_link", "L1 링크 (J1 구동 원판 + 허브 + J2 고정 수직 판, 너트 포켓·국소 보스, 아래 열린 홈)"),
                         ("J2_PivotBridge", "J2_pivot_bridge", "J2 수동 피벗 브릿지 (L1 판에 체결, 삽입 너트 구멍 2)"),
                         ("L2_Part", "L2_link", "L2 링크 (J2 구동부 + J3 고정 판)"),
                         ("J3_PivotBridge", "J3_pivot_bridge", "J3 수동 피벗 브릿지 (L2 머리에 체결)"),
                         ("L3_Part", "L3_link", "L3 링크 (J3 구동부 + J4 고정 판)"),
                         ("G_FingerA_Part", "gripper_finger_A_CONCEPT", "[개념 스터디, 구조 재검토 중] 그리퍼 손가락 A (서보 축에 클램프되는 기어 원판 + 손가락)"),
                         ("G_FingerB_Part", "gripper_finger_B_CONCEPT", "[개념 스터디, 구조 재검토 중] 그리퍼 손가락 B (기어 B 원판 + 손가락, 핀에서 회전)"),
                         ("G_PostB_Part", "gripper_post_B_CONCEPT", "[개념 스터디, 구조 재검토 중] 기어 B 지지 기둥 + 핀 + 캡 (L3 머리에 고정)")):
    sh, gp = local_and_gp(name)
    PART_DEFS[file] = dict(shape=sh, frame={
        "L0_BaseBracket": "Arm_Assembly 프레임 (원점 = J1 축 ∩ 본체 장착점, +Z 위로, 판 윗면 z = 0)",
        "L1_Part": "J1_Yaw 프레임 (원점 = J1 축 ∩ 본체 장착점 높이, 회전부 = 월드 Z)",
        "J2_PivotBridge": "J1_Yaw 프레임", "L2_Part": "J2_Pitch 프레임 (원점 = J2 축 위, +x = 링크 방향, 판 두께 = y)",
        "J3_PivotBridge": "J2_Pitch 프레임", "L3_Part": "J3_Pitch 프레임 (원점 = J3 축 위, +x = 링크 방향, 판 두께 = y)",
        "G_FingerA_Part": "Tool_Mount_J4Frame 안의 G_FingerA_Frame (원점 = J4 축, 개폐각 0)",
        "G_FingerB_Part": "Tool_Mount_J4Frame 안의 G_FingerB_Frame (원점 = 기어 B 핀 축, 개폐각 0)",
        "G_PostB_Part": "Tool_Mount_J4Frame (원점 = J4 축 ∩ L3 판 중심면)"}[name], desc=desc)

# 임시 탭 영역 박스 2개를 하우징 좌표 안의 위치로 (housing_S1_original 과 함께 불러오면 탭 위치를 볼 수 있다)
PART_DEFS["temp_tabs_IF01_in_housing_frame"] = dict(
    shape=Part.makeCompound([t.copy() for t in tabs_local]), multi=[("P", tabs_local[0]), ("M", tabs_local[1])],
    frame="하우징 좌표 (housing_S1_original 위에 겹쳐 쓴다)",
    desc="임시 탭 영역 박스 2개 (IF-01 v0 TabZone, 구멍 없음, 하우징 원본에 없음). 위치·크기만 보여주는 자리표시")
PART_DEFS["mockup_dummy_shaft_d5.9_l36"] = dict(
    shape=Part.makeCylinder(2.95, 36.0, V(0, 0, 17.9), V(0, 0, 1)), frame="하우징 좌표 (z_h 17.9 ~ 53.9, 하우징 Ref_Shaft 위치)",
    desc="목업 전용 더미 축 Ø5.9 x 36")

# ------------------------------------------------------------------ 조립 인스턴스 (이름은 ASCII)
INST = []   # dict(name, file, shape(local), gp, note)
for n in (1, 2, 3, 4):
    sh, gp = local_and_gp("H%d_Housing" % n)
    INST.append(dict(name="H%d_Housing_S1" % n, file="housing_S1_original", shape=sh, gp=gp, note="J%d 하우징 (S1 원본)" % n))
for name, nm, file, note in (("L0_BaseBracket", "L0_BaseBracket", "L0_base_bracket", ""), ("L1_Part", "L1_Part", "L1_link", ""),
                             ("J2_PivotBridge", "J2_PivotBridge", "J2_pivot_bridge", ""), ("L2_Part", "L2_Part", "L2_link", ""),
                             ("J3_PivotBridge", "J3_PivotBridge", "J3_pivot_bridge", ""), ("L3_Part", "L3_Part", "L3_link", ""),
                             ("G_FingerA_Part", "G_FingerA_Part", "gripper_finger_A_CONCEPT", "개념 스터디"),
                             ("G_FingerB_Part", "G_FingerB_Part", "gripper_finger_B_CONCEPT", "개념 스터디"),
                             ("G_PostB_Part", "G_PostB_Part", "gripper_post_B_CONCEPT", "개념 스터디")):
    sh, gp = local_and_gp(nm)
    INST.append(dict(name=name, file=file, shape=sh, gp=gp, note=note))
for n in (1, 2, 3, 4):
    for s in ("P", "M"):
        o = S_("IF01_TabZone_J%d_%s" % (n, s))
        sh = o.Shape.copy(); sh.Placement = App.Placement()
        INST.append(dict(name="H%d_TabZone_%s_TEMP" % (n, s), file=None, shape=sh, gp=o.getGlobalPlacement(),
                         note="임시 탭 영역(IF-01 v0, 구멍 없음). 파일: temp_tabs_IF01_in_housing_frame 은 하우징 좌표 기준"))
hull = S_("Hull_Ref")
hs = hull.Shape.copy(); hs.Placement = App.Placement()
INST.append(dict(name="Hull_Ref_REFERENCE", file=None, shape=hs, gp=hull.Placement, note="본체 Ø120 x 300 (참조용, GIVEN)"))


def com(sh):
    """솔리드별 부피 가중 무게중심 (Compound 는 CenterOfMass 속성이 없다)"""
    sol = sh.Solids
    if not sol:
        return sh.BoundBox.Center
    vt = sum(s.Volume for s in sol)
    c = App.Vector(0, 0, 0)
    for s in sol:
        c = c + s.CenterOfMass * s.Volume
    return c * (1.0 / vt)


def feat(doc, name, shape, pl=None):
    o = doc.addObject("Part::Feature", name)
    s = shape.copy()
    if pl is not None:
        s.Placement = pl
    o.Shape = s
    o.Label = name
    return o


# ------------------------------------------------------------------ 조립 STEP
expected = {"assembly": {}, "parts": {}}
adoc = App.newDocument("asm")
objs = []
for it in INST:
    o = feat(adoc, it["name"], it["shape"], it["gp"])
    objs.append(o)
    sh = o.Shape
    bb = sh.BoundBox
    expected["assembly"][it["name"]] = dict(volume=sh.Volume, com=[com(sh).x, com(sh).y, com(sh).z],
                                            bbox=[bb.XMin, bb.YMin, bb.ZMin, bb.XMax, bb.YMax, bb.ZMax], solids=len(sh.Solids), valid=sh.isValid())
adoc.recompute()
asm_path = os.path.join(OUT, "assembly", "arm-assembly.step")
Import.export(objs, asm_path)
w("조립 STEP: %s (%d 개 솔리드)" % (asm_path, len(objs)))

with open(os.path.join(OUT, "assembly", "part-list.csv"), "w", encoding="utf-8-sig", newline="") as f:
    cw = csv.writer(f)
    cw.writerow(["instance_name", "part_file(parts/)", "note", "home_pose_transform_row_major_3x4 (m11 m12 m13 tx ; m21 m22 m23 ty ; m31 m32 m33 tz) in mm, world frame"])
    for it in INST:
        m = it["gp"].toMatrix()
        cw.writerow([it["name"], (it["file"] + ".step") if it["file"] else "(조립 STEP 전용)", it["note"],
                     " ; ".join("%.6f %.6f %.6f %.4f" % (m.A11, m.A12, m.A13, m.A14) if i == 0 else
                                ("%.6f %.6f %.6f %.4f" % (m.A21, m.A22, m.A23, m.A24) if i == 1 else "%.6f %.6f %.6f %.4f" % (m.A31, m.A32, m.A33, m.A34))
                                for i in range(3))])

# ------------------------------------------------------------------ 부품 STEP
cat = []
for file, d in PART_DEFS.items():
    pdoc = App.newDocument("p_" + str(len(cat)))
    if "multi" in d:
        os_ = [feat(pdoc, "%s_%s" % (file, tag), s) for tag, s in d["multi"]]
    else:
        os_ = [feat(pdoc, file, d["shape"])]
    pdoc.recompute()
    pth = os.path.join(OUT, "parts", file + ".step")
    Import.export(os_, pth)
    sh = Part.makeCompound([o.Shape for o in os_])
    bb = sh.BoundBox
    expected["parts"][file] = dict(volume=sh.Volume, bbox=[bb.XMin, bb.YMin, bb.ZMin, bb.XMax, bb.YMax, bb.ZMax], solids=len(sh.Solids),
                                   valid=all(o.Shape.isValid() for o in os_), n_objects=len(os_))
    cat.append((file, d["frame"], d["desc"], len(sh.Solids), sh.Volume, bb))
    w("부품 STEP: %-34s 솔리드 %d 부피 %9.1f BoundBox %.1f x %.1f x %.1f" % (file, len(sh.Solids), sh.Volume, bb.XLength, bb.YLength, bb.ZLength))
with open(os.path.join(OUT, "parts", "parts-index.csv"), "w", encoding="utf-8-sig", newline="") as f:
    cw = csv.writer(f)
    cw.writerow(["file", "solids", "volume_mm3", "bbox_x_mm", "bbox_y_mm", "bbox_z_mm", "local_frame", "description"])
    for file, frame, desc, ns, vol, bb in cat:
        cw.writerow([file + ".step", ns, "%.1f" % vol, "%.2f" % bb.XLength, "%.2f" % bb.YLength, "%.2f" % bb.ZLength, frame, desc])

with open(os.path.join(OUT, "expected.json"), "w", encoding="utf-8") as f:
    json.dump(expected, f, ensure_ascii=False, indent=1)

# ------------------------------------------------------------------ 복사: STL, source(상대 경로 구조 유지), docs
for fn in os.listdir(os.path.join(BASE, "mockup", "stl")):
    shutil.copy2(os.path.join(BASE, "mockup", "stl", fn), os.path.join(OUT, "stl", fn))
shutil.copy2(os.path.join(BASE, "mockup", "README-mockup.md"), os.path.join(OUT, "stl", "README-print.md"))
for rel in (("assembly", "arm-concept.FCStd"), ("housing-mg90s", "housing-mg90s.FCStd"), ("common", "arm-std.FCStd"), ("servo-ref", "mg90s-ref.FCStd")):
    os.makedirs(os.path.join(OUT, "source", rel[0]), exist_ok=True)
    shutil.copy2(os.path.join(BASE, *rel), os.path.join(OUT, "source", *rel))
os.makedirs(os.path.join(OUT, "source", "scripts"), exist_ok=True)
shutil.copy2(os.path.join(BASE, "assembly", "scripts", "arm_fk.py"), os.path.join(OUT, "source", "scripts", "arm_fk.py"))
prd = os.path.join(BASE, "3dof-manipulator-prd")
shutil.copy2(os.path.join(prd, "HANDOVER-cad-review.md"), os.path.join(OUT, "docs", "HANDOVER-cad-review.md"))
shutil.copy2(os.path.join(prd, "PRD-12-concept-assembly.md"), os.path.join(OUT, "docs", "PRD-12-concept-assembly.md"))
w("복사 완료 (stl %d, source 4 + arm_fk.py, docs 2)" % len(os.listdir(os.path.join(OUT, "stl"))))
log.close()
print("DONE")
