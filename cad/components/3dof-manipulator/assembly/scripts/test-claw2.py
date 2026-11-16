import sys, math
sys.path.insert(0, r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts")
import FreeCAD as App
import Part
import claw_geom as C
Rt, Lt = 80.0, 50.0
body = C._poly_solid(C.tine_outline(Rt, Lt, 10, 4), -4, 4)
print("CLAW body valid", body.isValid(), "vol %.0f" % body.Volume, "solids", len(body.Solids))
b2 = body.fuse(C._cyl_z(0, 0, 7, -4, 4))
print("CLAW +root", len(b2.Solids), "vol %.0f" % b2.Volume)
sh, q = C.tine(Rt, Lt, 10, 4, 8, 7, 26, -4, 4, 5, 1.5, 5, 3.4)
for s in sh.Solids:
    bb = s.BoundBox
    print("CLAW solid vol %.0f bbox x %.1f..%.1f y %.1f..%.1f" % (s.Volume, bb.XMin, bb.XMax, bb.YMin, bb.YMax))
