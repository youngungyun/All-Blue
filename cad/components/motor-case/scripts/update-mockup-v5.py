# -*- coding: utf-8 -*-
"""motor-assembly-mockup-v5.FCStd 를 motor-case-v5 (깊이 75.2, 폭 58.5, 허브 -1) 에 맞춰 제자리 갱신한다 (FreeCADCmd, 한 번만).
목업의 부품은 하우징 좌표로 고정 배치된 복사본이다. v5 는 몸 전체가 원점에서 -X 로 1 mm 밀렸으므로(모터축 6.65 -> 5.65, PG9 벽 -28.25 -> -29.25)
하우징을 뺀 모든 부품(단면 복사본 포함)을 X -1 mm 이동하고, 하우징 본체·뚜껑·단면은 원본에서 다시 복사한다. 깊이 +3 은 모터 쪽이 아니라 뚜껑 쪽 여유로 늘어난다."""
import os

import FreeCAD as App
import Part

V = App.Vector
D = r"C:\geonhee\AllBlue\cad\components\motor-case\version 5"
src = App.openDocument(os.path.join(D, "motor-case-v5.FCStd"))
dst = App.openDocument(os.path.join(D, "motor-assembly-mockup-v5.FCStd"))
if abs(dst.Adapter.Placement.Base.x - 6.65) > 1e-6:
    raise RuntimeError("이미 이동됨 (Adapter x=%.2f)" % dst.Adapter.Placement.Base.x)
SHIFT = App.Placement(V(-1, 0, 0), App.Rotation())
for o in dst.Objects:
    if o.TypeId != "Part::Feature" or o.Name in ("Housing_Body", "Housing_Lid", "Sec_Housing_Body", "Sec_Housing_Lid"):
        continue
    o.Placement = SHIFT.multiply(o.Placement)
box = Part.makeBox(200, 100, 300, V(-100, -100, -100))
for nm in ("Housing_Body", "Housing_Lid"):
    shp = src.getObject(nm).Shape.copy()
    dst.getObject(nm).Shape = shp
    dst.getObject("Sec_" + nm).Shape = shp.common(box)
dst.recompute()
body, lid = dst.Housing_Body.Shape, dst.Housing_Lid.Shape
lines = ["motor-assembly-mockup-v5 갱신 (motor-case-v5: 깊이 75.2, 폭 58.5, 몸 전체 X -1)"]
for nm in ("Adapter", "Horn", "Screw_M3", "Motor_Case_Bottom", "Motor_Case_Middle", "Motor_Case_Top", "Motor_Shaft", "Bearing_626ZZ", "OilSeal", "Pin6", "PG9_Body", "PG9_Nut"):
    s = dst.getObject(nm).Shape
    ov = s.common(body).Volume
    lines.append("%s: 하우징 본체와 겹침 %.2f mm3 | 뚜껑과 겹침 %.2f mm3" % (nm, ov, s.common(lid).Volume))
mot = [dst.getObject(n).Shape for n in ("Motor_Case_Bottom", "Motor_Case_Middle", "Motor_Case_Top")]
zmax = max(m.BoundBox.ZMax for m in mot)
lines.append("서보 바닥(Z %.2f) ~ 뚜껑 안쪽(Z %.2f) 간격: %.2f mm  (v4: 2.95)" % (zmax, 75.2, 75.2 - zmax))
cab = [dst.getObject("Motor_Cable%d" % i).Shape for i in range(5)]
lines.append("전선 X 범위 %.2f ~ %.2f, PG9 벽 안쪽 면 X %.2f" % (min(c.BoundBox.XMin for c in cab), max(c.BoundBox.XMax for c in cab), -29.25 + 4))
bm = min(m.BoundBox.XMin for m in mot)
lines.append("서보 바닥면 X %.2f ~ PG9 벽 안쪽 면 X %.2f 간격 %.2f / 서보 +X 끝 %.2f ~ 맞은편 벽 안쪽 %.2f 간격 %.2f" % (bm, -25.25, bm + 25.25, max(m.BoundBox.XMax for m in mot), 25.25, 25.25 - max(m.BoundBox.XMax for m in mot)))
rep = os.path.join(D, "motor-assembly-mockup-v5-report.txt")
with open(rep, "a", encoding="utf-8") as f:
    f.write("\n\n==== v5 갱신 (깊이 75.2 / 폭 58.5) ====\n" + "\n".join(lines) + "\n")
print("\n".join(lines))
dst.save()
print("SAVED")
