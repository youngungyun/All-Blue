# -*- coding: utf-8 -*-
"""motor-case-v3 를 복사해 motor-case-v4 를 만든다 (FreeCADCmd, 이미 있으면 중단). v3 는 수정하지 않는다.
v4 변경 (출력 시험 결과 반영):
  1) PG9 구멍을 +X 벽에서 반대쪽 평행한 면(−X 벽, 모터 아랫면이 닿는 벽)으로 옮김. 모터는 Z 26 이후부터라 그 앞쪽 빈 곳(Z 약 18)에 둠: PG9StartFromFront 18.5 -> 10.5
  2) 뚜껑이 안 닫혀서 깊이 +3 mm: Depth 69.2 -> 72.2
"""
import os
import shutil

import FreeCAD as App

D = r"C:\geonhee\AllBlue\cad\components\motor-case"
SRC = os.path.join(D, "version 3", "motor-case-v3.FCStd")
DST = os.path.join(D, "version 4", "motor-case-v4.FCStd")
if os.path.exists(DST):
    raise RuntimeError("이미 파일이 있습니다: " + DST)
shutil.copyfile(SRC, DST)
doc = App.openDocument(DST)
sh = doc.Parameters


def setp(alias, expr, note):
    c = sh.getCellFromAlias(alias)
    old = sh.getContents(c)
    sh.set(c, expr)
    r = c[1:]
    desc = sh.getContents("C" + r)
    sh.set("C" + r, "'" + note + " | 이전(v3): " + old + " | " + desc.lstrip("'"))
    return old


print(setp("Depth", "=72.2 mm", "v4: 뚜껑이 안 닫혀 +3 mm (69.2 -> 72.2)"))
print(setp("PG9StartFromFront", "=10.5 mm", "v4: PG9 를 반대쪽 평행 벽(−X)으로 이동하면서 모터 앞쪽 빈 곳에 맞춤 (18.5 -> 10.5). 구멍 중심 Z = 10.5 + 7.75 = 18.25"))
# PG9 구멍 스케치를 −X 벽으로: 위치 X = −Width/2, 법선을 −X 로 뒤집음(Z 둘레 180°), 관통 길이 = 왼쪽 벽 두께
sk = doc.PG9_HoleSketch
old = sk.AttachmentOffset
sk.AttachmentOffset = App.Placement(App.Vector(-28.25, 0, 0), App.Rotation(App.Vector(0, 0, 1), 180).multiply(old.Rotation))
sk.setExpression(".AttachmentOffset.Base.x", "-Parameters.Width / 2")
doc.PG9_HolePocket.setExpression("Length", "Parameters.LeftWallThickness")
doc.Comment = "v4 = v3 + (1) PG9 구멍을 반대쪽 평행 벽(−X)으로 이동 (StartFromFront 18.5->10.5), (2) 깊이 +3 mm (69.2->72.2). 허브·베어링·오일씰 등은 v3 와 동일."
doc.recompute()
b = doc.Housing_Body.Shape; l = doc.Housing_Lid.Shape
bb = b.BoundBox
print("body valid", b.isValid(), "solids", len(b.Solids), "vol %.0f" % b.Volume, "bbox %.1f x %.1f x %.1f" % (bb.XLength, bb.YLength, bb.ZLength), "lid vol %.0f" % l.Volume)
for a in ("PG9OffsetZ", "PG9MarginFront", "PG9MarginStep", "PG9MarginSide", "StepWallMin", "BossMarginOuter"):
    print(a, sh.get(a))
bad = [o.Name for o in doc.Objects if "Invalid" in o.State]
print("invalid", bad)
doc.save()
print("SAVED", DST)
