# -*- coding: utf-8 -*-
"""motor-case-v5.FCStd 를 제자리에서 수정한다 (FreeCADCmd, 새 파일 없음, 한 번만 실행).
v5 변경:
  1) 뚜껑이 안 닫혀서 깊이(앞뒤 길이) +3 mm: Depth 72.2 -> 75.2
  2) 전선 여유: PG9 벽은 제자리, 맞은편 벽을 바깥으로 +2 mm: Width 56.5 -> 58.5
     몸통 스케치가 원점 기준 좌우 대칭이라 Width 만 키우면 PG9 벽(−X)도 1 mm 밀리고 모터축도 같이 밀린다.
     PG9 벽·모터축·허브 사이의 상대 위치를 그대로 두려고 HubCenterX 를 −1 mm 로 같이 옮긴다 (몸 전체가 원점에서 −X 쪽으로 1 mm 밀린 것과 같음).
     PG9 벽~모터축 거리 34.9 는 그대로, 맞은편 벽까지는 +2."""
import FreeCAD as App

P = r"C:\geonhee\AllBlue\cad\components\motor-case\version 5\motor-case-v5.FCStd"
doc = App.openDocument(P)
sh = doc.Parameters
if sh.get("Width").Value != 56.5:
    raise RuntimeError("이미 수정됨")


def setp(alias, expr, note):
    c = sh.getCellFromAlias(alias)
    old = sh.getContents(c)
    sh.set(c, expr)
    r = c[1:]
    desc = sh.getContents("C" + r)
    sh.set("C" + r, "'" + note + " | 이전(v4): " + old + " | " + desc.lstrip("'"))


ax0 = sh.get("ServoAxisX").Value
setp("Depth", "=75.2 mm", "v5: 뚜껑이 안 닫혀 +3 mm (72.2 -> 75.2)")
setp("Width", "=58.5 mm", "v5: 전선 여유, PG9 벽은 제자리·맞은편 벽 바깥으로 +2 mm (56.5 -> 58.5)")
setp("HubCenterX", "=-1 mm", "v5: Width +2 가 대칭으로 늘어 PG9 벽이 1 mm 밀리므로 허브도 같이 -1 mm")
doc.Comment = "v5 = v4 복사 + (1) 깊이 +3 (72.2->75.2), (2) 폭 +2 (56.5->58.5, PG9 벽은 제자리·맞은편 벽 바깥, 허브 중심 -1). 나머지는 v4 와 동일."
doc.recompute()
g = lambda n: sh.get(n).Value
print("ServoAxisX old %.2f new %.2f | PG9 벽 X %.2f | 축-벽 거리 %.2f" % (ax0, g("ServoAxisX"), -g("Width") / 2, g("ServoAxisX") + g("Width") / 2))
b, l = doc.Housing_Body.Shape, doc.Housing_Lid.Shape
bb, lb = b.BoundBox, l.BoundBox
print("body valid", b.isValid(), "solids", len(b.Solids), "vol %.0f" % b.Volume, "bbox X %.2f..%.2f Y %.2f..%.2f Z %.2f..%.2f" % (bb.XMin, bb.XMax, bb.YMin, bb.YMax, bb.ZMin, bb.ZMax))
print("lid valid", l.isValid(), "solids", len(l.Solids), "vol %.0f" % l.Volume, "bbox X %.2f..%.2f Y %.2f..%.2f Z %.2f..%.2f" % (lb.XMin, lb.XMax, lb.YMin, lb.YMax, lb.ZMin, lb.ZMax))
for a in ("PG9OffsetZ", "PG9MarginFront", "PG9MarginStep", "PG9MarginSide", "StepWallMin", "BossMarginOuter", "HubHoleX1", "HubHoleX2"):
    print(a, sh.get(a))
print("invalid", [o.Name for o in doc.Objects if "Invalid" in o.State])
doc.save()
print("SAVED")
