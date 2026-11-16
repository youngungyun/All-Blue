# -*- coding: utf-8 -*-
"""shaft-adapter-v4.FCStd 에 시험용 원판 TestDisc 를 추가한다 (FreeCADCmd, 이미 있으면 중단). 새 파일은 만들지 않는다.
시험용 원판: 어댑터 몸통(Ø19) 대신 얇은 판(td_t = 4 mm) + 혼 체결 핀 12개 + 가운데 M3 구멍 + 혼 돌기 홈. Ø6 소켓은 없음.
핀 위치는 어댑터와 같은 Params(row_d, lat)를 쓴다 → 값을 바꾸면 원판도 바뀐다. 목적: row_d / lat 를 살짝씩 바꿔 가며 혼에 맞는 값을 찾는 출력 시험.
방향: 바닥(z=0)이 베드, 핀이 위(+z)."""
import os

import FreeCAD as App

P = r"C:\geonhee\AllBlue\cad\components\motor-case\version 4\shaft-adapter-v4.FCStd"
doc = App.openDocument(P)
if doc.getObject("TestDisc"):
    raise RuntimeError("TestDisc 가 이미 있습니다")
sh = doc.Params
last = max(int(c[1:]) for c in sh.getUsedCells() if c.startswith("A"))
r = last + 1
sh.set("A%d" % r, "'--- 시험용 원판 (핀 간격 맞춤 시험) ---"); sh.setStyle("A%d" % r, "bold"); r += 1
sh.set("A%d" % r, "'td_t"); sh.set("B%d" % r, "=4 mm"); sh.setAlias("B%d" % r, "td_t")
sh.set("C%d" % r, "'ASSUMED"); sh.set("D%d" % r, "'얇게 빨리 출력"); sh.set("E%d" % r, "'시험용 원판 두께 (핀은 위로 pin_len 만큼)")
sh.setBackground("B%d" % r, (1.0, 0.95, 0.65)); sh.setBackground("C%d" % r, (1.0, 0.95, 0.65))
doc.recompute()


def cyl(name, rad, h, x="0 mm", y="0 mm", z="0 mm"):
    o = doc.addObject("Part::Cylinder", name)
    o.setExpression("Radius", rad); o.setExpression("Height", h)
    o.setExpression(".Placement.Base.x", x); o.setExpression(".Placement.Base.y", y); o.setExpression(".Placement.Base.z", z)
    return o


disc = cyl("TD_Disc", "Params.ad_od / 2", "Params.td_t")
hole = cyl("TD_Hole", "Params.scr_hole_d / 2", "Params.td_t + 2 mm", z="-1 mm")
pock = cyl("TD_Pocket", "Params.recess_d / 2", "Params.recess_depth + 1 mm", z="Params.td_t - Params.recess_depth")
tools = doc.addObject("Part::MultiFuse", "TD_Tools"); tools.Shapes = [hole, pock]
body = doc.addObject("Part::Cut", "TD_Body"); body.Base, body.Tool = disc, tools
pins = []
R_ = "Params.row_d"
i = 0
for rot in (0, 90, 180, 270):
    for off in ("0 mm", "Params.lat", "-Params.lat"):
        if rot == 0:
            px, py = R_, off
        elif rot == 90:
            px, py = "-(%s)" % off, R_
        elif rot == 180:
            px, py = "-" + R_, "-(%s)" % off
        else:
            px, py = off, "-" + R_
        i += 1
        pins.append(cyl("TD_Pin%02d" % i, "Params.pin_d / 2", "Params.pin_len + Params.pin_embed", x=px, y=py, z="Params.td_t - Params.pin_embed"))
final = doc.addObject("Part::MultiFuse", "TestDisc"); final.Shapes = [body] + pins
final.Label = "[시험용 원판] 핀 12개 + M3 구멍 + 돌기 홈 (두께 4)"
doc.recompute()
s = final.Shape
bb = s.BoundBox
print("TestDisc valid", s.isValid(), "solids", len(s.Solids), "vol %.0f" % s.Volume, "bbox %.1f x %.1f x %.1f" % (bb.XLength, bb.YLength, bb.ZLength))
doc.save()
print("SAVED")
