# -*- coding: utf-8 -*-
"""3지 갈고리 그리퍼 손가락 치수 탐색 (순수 파이썬, FreeCAD 불필요). 평면(X: 축 방향, r: 반지름)에서 한 손가락을 계산한다."""
import math, itertools

def tine_pts(Hr, d0, Rt, Lt, w0, wt, phi, n=60):
    """힌지 H=(0, Hr). 중심선 방향각 d(s) = d0 + phi - s/Rt (도→라디안). 안쪽(축 쪽) 가장자리 점 리스트와 끝점 반환."""
    pts_in = []
    x, r = 0.0, Hr
    ds = Lt / n
    for k in range(n + 1):
        s = k * ds
        d = math.radians(d0 + phi) - s / Rt
        w = wt + (w0 - wt) * (1 - s / Lt) ** 1.5
        nx, nr = math.sin(d), -math.cos(d)
        pts_in.append((x + nx * w / 2, r + nr * w / 2))
        if k < n:
            x += math.cos(d) * ds
            r += math.sin(d) * ds
    return pts_in, (x, r)

def r_ins(pts):
    best = 0
    for xc in [i * 0.5 for i in range(-20, 200)]:
        dmin = min(math.hypot(px - xc, pr) for px, pr in pts)
        best = max(best, dmin)
    return best

res = []
for Hr, d0, Rt, Lt in itertools.product((26, 30), (0, 10, 20), (35, 45, 60), (55, 65)):
    ok = True
    row = []
    for phi in (0, 15, 30, 45):
        pts, tip = tine_pts(Hr, d0, Rt, Lt, 10, 4, -phi if False else phi)
        row.append((phi, r_ins(pts), tip[1]))
    res.append(((Hr, d0, Rt, Lt), row))
for cfg, row in res:
    # 닫힘(phi=0)에서 안쪽 반지름 < 15, phi=45 에서 >= 28 가 되는 조합만
    if row[0][1] < 16 and row[3][1] >= 26 and row[0][2] > 0:
        print("CFG", cfg, " | ".join("phi %d: 내접반지름 %.1f 끝반지름 %.1f" % (p, a, b) for p, a, b in row))
