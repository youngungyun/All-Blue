# -*- coding: utf-8 -*-
"""3지 갈고리, 링크를 바깥(링 뒤쪽)으로 뺀 구조의 레버·링크 치수 탐색 (평면)."""
import itertools, math
Hr = 24.0
HUB_R, HUB_X0, HUB_X1 = 11.0, -22.0, -14.0
def clear(pts, minr=HUB_R + 4.5):
    for x, r in pts:
        if HUB_X0 - 4 <= x <= HUB_X1 + 4 and r < minr:
            return False
    return True
rows = []
for e, a0, Ll, rs in itertools.product((14, 18, 22, 26, 30, 34), (110, 125, 140, 155, 170), (20, 24, 28, 32, 36, 40, 46), (8, 10, 12, 14)):
    xs, okk = [], True
    for phi in range(0, 51, 5):
        a = math.radians(a0 + phi)
        qx, qr = e * math.cos(a), Hr + e * math.sin(a)
        dr = qr - rs
        if Ll * Ll < dr * dr + 36:
            okk = False; break
        sx = qx - math.sqrt(Ll * Ll - dr * dr)
        # 레버, 링크 점들이 허브(반지름 11, X -22~-14)를 지나는지
        lev = [(e * t * math.cos(a), Hr + e * t * math.sin(a)) for t in [i / 8 for i in range(9)]]
        lnk = [(sx + (qx - sx) * t, rs + (qr - rs) * t) for t in [i / 8 for i in range(9)]]
        if not (clear(lev) and clear(lnk)):
            okk = False; break
        xs.append(sx)
    if not okk: continue
    # 슬라이더는 허브 뒤: S + 5 <= -22 -> S <= -27 (모든 자세)
    if max(xs) > -27: continue
    mono = all(xs[i] > xs[i + 1] for i in range(len(xs) - 1)) or all(xs[i] < xs[i + 1] for i in range(len(xs) - 1))
    stroke = abs(xs[-1] - xs[0])
    if mono and stroke >= 15:
        rows.append((stroke, min(xs), max(xs), e, a0, Ll, rs, xs[0], xs[-1]))
rows.sort(key=lambda r: (r[1], -r[0]))      # 가장 짧게(슬라이더가 허브에 가까운) 순
for r in rows[:15]:
    print("stroke %.1f S 범위 %.0f ~ %.0f | e%d a0 %d Ll%d rs%d | 닫힘 S %.1f 열림 S %.1f" % r)
print(len(rows))
