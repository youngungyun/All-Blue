# -*- coding: utf-8 -*-
"""그리퍼 손가락 치수 탐색 (FreeCADCmd): 곡률 반경 Rf, 길이 Lf 에 따른 닫힘각, 벌어짐 간격, 들어가는 물체 지름을 계산한다. 문서를 만들지 않는다."""
import math, os, sys

sys.path.insert(0, r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts")
import FreeCAD as App
import Part
import gripper_geom as G

V = App.Vector
GD = 44.0
Y0, H = -20.5, 16.0
YM = Y0 + H / 2
for Rf, Lf in ((90, 85), (70, 85), (60, 85), (50, 85), (45, 85), (40, 80)):
    ac = G.close_angle(Rf, Lf, GD, 4.0)
    fa = G.finger(Rf, Lf, 16.0, 4.0, Y0, H)
    out = []
    for dj in (0, 15, 30, 45):
        al = ac + dj
        a = fa.copy(); a.rotate(V(0, 0, 0), V(0, 1, 0), al)
        m = App.Matrix(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, GD)
        b = a.transformed(m)
        tipgap = a.distToShape(b)[0]
        best = 0
        xt, zt = G.tip_point(Rf, Lf)
        for k in range(0, 60):
            xc = 25 + k * 1.0
            if xc > xt:
                break
            v = Part.Vertex(V(xc, YM, GD / 2))
            d = min(v.distToShape(a)[0], v.distToShape(b)[0])
            best = max(best, d)
        out.append("+%d도: 손가락 간격 %.1f / 지름 %.0f" % (dj, tipgap, 2 * best))
    print("EXP", "Rf %d Lf %d 닫힘각 %.1f" % (Rf, Lf, ac), " | ".join(out))
