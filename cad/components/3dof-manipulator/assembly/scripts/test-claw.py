import sys, math
sys.path.insert(0, r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts")
import FreeCAD as App
import claw_geom as C
Hr, Rt, Lt = 22.0, 80.0, 50.0
sh, (qx, qy) = C.tine(Rt, Lt, 10, 4, 8, 7, 26, -4, 4, 5, 1.5, 5, 3.4)
print("CLAW tine valid", sh.isValid(), "solids", len(sh.Solids), "vol %.0f" % sh.Volume, "Q (%.2f, %.2f)" % (qx, qy))
Ll, rs, Ls, c, Lr, O = 32.0, 6.0, 20.0, 20.0, 44.0, 100.0
phis = [0, 10, 20, 30, 40, 50]
S = C.solve_stroke(Hr, qx, qy, Ll, rs, phis)
print("CLAW S_x", ["%.1f" % v for v in S], "stroke %.1f" % (S[-1] - S[0]))
Sopen = S[-1]
xH = O + c + Lr + Ls - Sopen
print("CLAW xH %.1f" % xH)
for ph, s in zip(phis, S):
    R = xH + s - Ls
    D = R - O
    ca = (D * D + c * c - Lr * Lr) / (2 * c * D)
    print("CLAW phi %d R_x %.1f crank %.1f deg" % (ph, R, math.degrees(math.acos(ca))))
l = C.link_plates(Ll, 8, 3, 2.5, 3.4)
print("CLAW link valid", l.isValid(), "vol %.0f" % l.Volume)
