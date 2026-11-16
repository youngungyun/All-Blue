# -*- coding: utf-8 -*-
"""shaft-adapter-v5.FCStd 를 제자리에서 수정한다 (FreeCADCmd, 새 파일 없음, 한 번만 실행).
v5 변경(출력 시험 + 실측 반영):
  (1) 혼 가운데 돌출부 실측 Ø9.5 × 1.5 -> 홈 Ø9.8 (한쪽 여유 0.15) × 깊이 1.7 (나사 체결 포함 1.5 이내, 안전하게 1.7)
  (2) 홈 -> M3 구멍(Ø3.4, 턱 두께 web_min 1.5) -> Ø6 소켓 순서. 전체 높이 ad_t 11.45 는 그대로(하우징 깊이 영향 없음), 소켓 깊이는 계산값.
핀 간격 row_d / lat 는 건드리지 않는다 (시험 조합별 값은 export-adapter-v5.py 에서 바꿔서 내보냄)."""
import FreeCAD as App

P = r"C:\geonhee\AllBlue\cad\components\motor-case\version 5\shaft-adapter-v5.FCStd"
doc = App.openDocument(P)
sh = doc.Params
ROW = {}
for c in sh.getUsedCells():
    if c.startswith("A"):
        t = sh.getContents(c)
        ROW[t.lstrip("'")] = int(c[1:])
if sh.get("web_min").Value == 1.5:
    raise RuntimeError("이미 수정됨")


def setrow(name, value, status, src, desc):
    r = ROW[name]
    sh.set("B%d" % r, value)
    sh.set("C%d" % r, "'" + status); sh.set("D%d" % r, "'" + src); sh.set("E%d" % r, "'" + desc)
    col = {"MEASURED": (0.80, 1.00, 0.80), "CALC": (0.88, 0.88, 0.88), "ASSUMED": (1.00, 0.95, 0.65)}[status]
    sh.setBackground("B%d" % r, col); sh.setBackground("C%d" % r, col)


setrow("bump_r", "=4.75 mm", "MEASURED", "사용자 실측 (2026-10-27, 보유 서보 혼 지름 9.5)", "혼 가운데 돌출부 반지름 (Ø9.5)")
setrow("bump_h", "=1.7 mm", "ASSUMED", "실측 1.5 (나사 체결 포함 1.5 이내) + 안전 0.2", "돌출부 높이 설계값 (홈 깊이 = 이 값)")
setrow("bump_clr", "=0.15 mm", "ASSUMED", "FDM 여유", "돌출부 홈 한쪽 여유 (홈 Ø9.8)")
setrow("recess_depth", "=bump_h", "CALC", "계산", "돌출부 홈 깊이 = 돌출부 설계 높이 1.7")
setrow("web_min", "=1.5 mm", "ASSUMED", "사용자 확인: 턱 두께 1.5", "M3 구멍 구간(턱) 두께 = 홈 바닥 ~ Ø6 소켓 바닥. Ø6 핀이 모터축/나사에 직접 닿지 않게 막음")
setrow("ad_t", "=11.45 mm", "ASSUMED", "v4 와 같은 값 유지 (하우징 깊이 영향 없음)", "어댑터 전체 두께 (앞면 ~ 혼과 닿는 뒷면)")
setrow("sock_depth", "=ad_t - web_min - recess_depth", "CALC", "계산", "Ø6 소켓 깊이 = 11.45 - 1.5 - 1.7 = 8.25 (소켓 바닥에 혼 나사 머리 2.35 가 앉음)")
setrow("sock_pin_depth", "=sock_depth - scr_head_h", "CALC", "계산", "핀이 실제로 삽입되는 깊이 (소켓 깊이 - 나사 머리)")
doc.recompute()
g = lambda n: sh.get(n).Value
print("recess_d %.2f recess_depth %.2f web_min %.2f sock_depth %.2f ad_t %.2f pin_depth %.2f need_depth %.2f" % (
    g("recess_d"), g("recess_depth"), g("web_min"), g("sock_depth"), g("ad_t"), g("sock_pin_depth"), g("need_depth")))
s = doc.Adapter.Shape
bb = s.BoundBox
print("Adapter valid", s.isValid(), "solids", len(s.Solids), "vol %.0f" % s.Volume, "bbox %.1f x %.1f x %.1f" % (bb.XLength, bb.YLength, bb.ZLength))
doc.getObject("Adapter").Label = "[어댑터 v5] 혼 돌출부 홈 Ø9.8×1.7 → M3 구멍(턱 1.5) → Ø6 소켓"
doc.save()
print("SAVED")
