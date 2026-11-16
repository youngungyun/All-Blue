# -*- coding: utf-8 -*-
"""
motor-case-v3.FCStd 에 링크 고정용 허브(옆 플랜지 2개)를 추가한다 (FreeCADCmd, 한 번만 실행 — HubThickness alias 가 있으면 중단).
허브 = 앞면(Z=0~HubThickness) 높이 방향(±Y) 양옆으로 뻗은 판. 판마다 M3 볼트 구멍 2개(Z 방향 관통, Ø3.4) +
뒷면(Z=HubThickness) 쪽에서 파 넣은 M3 육각 너트 홈. 링크 판은 앞면(Z<0)에 대고 볼트 머리 + 와셔가 그쪽에 온다.
방수 벽(앞벽, 측벽)에는 구멍을 뚫지 않는다: 구멍은 전부 본체 윤곽 바깥(|Y| > Height/2)에 있다.
"""
import os

import FreeCAD as App

PATH = r"C:\geonhee\AllBlue\cad\components\motor-case\version 3\motor-case-v3.FCStd"
doc = App.openDocument(PATH)
sh = doc.Parameters
if sh.getCellFromAlias("HubThickness"):
    raise RuntimeError("이미 허브가 추가된 파일입니다 (HubThickness alias 존재). 중단합니다.")
last = max(int(c[1:]) for c in sh.getUsedCells() if c.startswith("A"))

ROWS = [
    ("HubThickness", "=4 mm", "링크 고정 허브 판 두께 (Z, 앞면 Z=0 ~ 4). 너트 홈 깊이 2.6 + 바닥 1.4 (ASSUMED)"),
    ("HubProtrusion", "=10.5 mm", "허브가 본체 위/아래 면(|Y| = Height/2)에서 바깥으로 나온 길이 (ASSUMED). 너트 홈 모서리원이 양쪽에서 1.9 mm 벽을 남기도록 정함"),
    ("HubLength", "=40 mm", "허브 판 X 방향 길이 (ASSUMED)"),
    ("HubCenterX", "=0 mm", "허브 판 X 중심 (본체 중심 기준, ASSUMED)"),
    ("HubBoltSpacing", "=28 mm", "허브 한 장의 볼트 2개 간격 (X, ASSUMED). 구멍 가장자리 ~ 판 끝 = (HubLength - 간격)/2 - 반지름"),
    ("M3HoleDiameter", "=3.4 mm", "M3 볼트 통과 구멍 지름 (M3 + 여유 0.4, FDM 수축 감안)"),
    ("M3NutAcrossFlats", "=5.8 mm", "M3 육각 너트 홈 대변 (너트 표준 5.5 + 0.3 여유, 출력 후 조정)"),
    ("M3NutDepth", "=2.6 mm", "M3 너트 홈 깊이 (너트 두께 2.4 + 0.2 여유)"),
    ("M3WasherOD", "=7 mm", "M3 와셔 외경 (참고값, 형상 미참조). 볼트 머리 쪽(링크 판 앞면)에 사용"),
    ("HubHoleY", "=Height / 2 + HubProtrusion / 2", "[계산값] 볼트 구멍 중심의 |Y| (허브 판 폭의 가운데)"),
    ("HubHoleX1", "=HubCenterX - HubBoltSpacing / 2", "[계산값] 볼트 구멍 X 위치 1"),
    ("HubHoleX2", "=HubCenterX + HubBoltSpacing / 2", "[계산값] 볼트 구멍 X 위치 2"),
    ("HubTrapFloor", "=HubThickness - M3NutDepth", "[계산값] 너트 홈 바닥 ~ 앞면(Z=0) 두께, 1.2 mm 이상이어야 함 (< 1.2 면 얇음)"),
    ("HubNutCorner", "=M3NutAcrossFlats / cos(30 deg)", "[계산값] 너트 홈 대각 (모서리~모서리)"),
    ("HubMarginBody", "=HubProtrusion / 2 - HubNutCorner / 2", "[계산값] 너트 홈 모서리 ~ 본체 측면 여유 (Y), 1.5 mm 이상 권장"),
    ("HubMarginEdge", "=(HubLength - HubBoltSpacing) / 2 - HubNutCorner / 2", "[계산값] 너트 홈 모서리 ~ 허브 판 X 끝 여유, 1.5 mm 이상 권장"),
]
r = last + 1
for name, val, desc in ROWS:
    sh.set("A%d" % r, "'" + name)
    sh.set("B%d" % r, val)
    sh.setAlias("B%d" % r, name)
    sh.set("C%d" % r, "'" + desc)
    r += 1
doc.recompute()

body = doc.getObject("Housing_Body")
xy = [f for f in body.Origin.OriginFeatures if f.Role == "XY_Plane"][0]


def prim(typ, name, label, off_exprs, props=None, exprs=None):
    o = body.newObject(typ, name)
    o.Label = label
    o.AttachmentSupport = [(xy, "")]
    o.MapMode = "FlatFace"
    for k, v in (props or {}).items():
        setattr(o, k, v)
    for k, v in off_exprs.items():
        o.setExpression(k, v)
    for k, v in (exprs or {}).items():
        o.setExpression(k, v)
    return o


# 허브 판 2장 (+Y, -Y). 본체 앞벽 안쪽으로 1 mm 겹쳐서 확실히 융합.
prim("PartDesign::AdditiveBox", "Hub_PlateP", "Hub_PlateP (+Y 허브 판)",
     {".AttachmentOffset.Base.x": "Parameters.HubCenterX - Parameters.HubLength / 2", ".AttachmentOffset.Base.y": "Parameters.Height / 2 - 1 mm",
      ".AttachmentOffset.Base.z": "0 mm"},
     exprs={"Length": "Parameters.HubLength", "Width": "Parameters.HubProtrusion + 1 mm", "Height": "Parameters.HubThickness"})
prim("PartDesign::AdditiveBox", "Hub_PlateM", "Hub_PlateM (-Y 허브 판)",
     {".AttachmentOffset.Base.x": "Parameters.HubCenterX - Parameters.HubLength / 2", ".AttachmentOffset.Base.y": "-Parameters.Height / 2 - Parameters.HubProtrusion",
      ".AttachmentOffset.Base.z": "0 mm"},
     exprs={"Length": "Parameters.HubLength", "Width": "Parameters.HubProtrusion + 1 mm", "Height": "Parameters.HubThickness"})

for sgn, sname in ((1, "P"), (-1, "M")):
    for n, xa in ((1, "HubHoleX1"), (2, "HubHoleX2")):
        ysgn = "" if sgn > 0 else "-"
        prim("PartDesign::SubtractiveCylinder", "Hub_Hole%s%d" % (sname, n), "Hub_Hole%s%d (M3 볼트 구멍, 관통)" % (sname, n),
             {".AttachmentOffset.Base.x": "Parameters." + xa, ".AttachmentOffset.Base.y": ysgn + "Parameters.HubHoleY", ".AttachmentOffset.Base.z": "-1 mm"},
             exprs={"Radius": "Parameters.M3HoleDiameter / 2", "Height": "Parameters.HubThickness + 2 mm"})
        prim("PartDesign::SubtractivePrism", "Hub_Trap%s%d" % (sname, n), "Hub_Trap%s%d (M3 너트 홈, 뒷면에서)" % (sname, n),
             {".AttachmentOffset.Base.x": "Parameters." + xa, ".AttachmentOffset.Base.y": ysgn + "Parameters.HubHoleY",
              ".AttachmentOffset.Base.z": "Parameters.HubTrapFloor"},
             props={"Polygon": 6},
             exprs={"Circumradius": "Parameters.M3NutAcrossFlats / 2 / cos(30 deg)", "Height": "Parameters.M3NutDepth + 1 mm"})
doc.recompute()

bad = [o.Name for o in doc.Objects if "Invalid" in o.State or "Error" in str(o.State)]
s = body.Shape
b = s.BoundBox
print("invalid:", bad)
print("Housing_Body valid=%s solids=%d vol=%.0f bbox x %.1f..%.1f y %.1f..%.1f z %.1f..%.1f" % (s.isValid(), len(s.Solids), s.Volume, b.XMin, b.XMax, b.YMin, b.YMax, b.ZMin, b.ZMax))
for a in ("HubHoleY", "HubHoleX1", "HubHoleX2", "HubTrapFloor", "HubNutCorner", "HubMarginBody", "HubMarginEdge"):
    print(a, sh.get(a))
doc.save()
print("SAVED", PATH)
