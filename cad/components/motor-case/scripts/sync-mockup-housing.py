# -*- coding: utf-8 -*-
"""
목업 안의 하우징 복제본을 원본 motor-case-vN.FCStd 의 현재 모양으로 갱신한다 (FreeCADCmd).
목업의 Housing_Body / Housing_Lid 는 원본과 링크된 것이 아니라 모양을 복사해 둔 Part::Feature 이다 → 원본을 고쳐도 자동으로 바뀌지 않는다.
원본을 고친 뒤 이 스크립트를 실행하면 하우징 본체·뚜껑과 단면 복사본(Sec_*)만 새로 복사한다. 다른 부품(모터, 어댑터 등)은 건드리지 않는다.
사용: freecadcmd sync-mockup-housing.py  (환경변수 VER=v3 기본). 목업과 원본이 GUI 에서 열려 있으면 먼저 닫고 실행.
"""
import os

import FreeCAD as App
import Part

V = App.Vector
VER = os.environ.get("VER", "v3")
D = r"C:\geonhee\AllBlue\cad\components\motor-case"
src = App.openDocument(os.path.join(D, "version " + VER[1:], "motor-case-%s.FCStd" % VER))
dst = App.openDocument(os.path.join(D, "version " + VER[1:], "motor-assembly-mockup-%s.FCStd" % VER))
box = Part.makeBox(200, 100, 300, V(-100, -100, -100))   # y -100..0 (단면 보기)
for nm in ("Housing_Body", "Housing_Lid"):
    shp = src.getObject(nm).Shape.copy()
    dst.getObject(nm).Shape = shp
    dst.getObject("Sec_" + nm).Shape = shp.common(box)
dst.recompute()
dst.save()
print("synced", VER, "body vol %.0f" % dst.Housing_Body.Shape.Volume)
