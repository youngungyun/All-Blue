# -*- coding: utf-8 -*-
"""3지 갈고리: 성게 지름 40 mm(반지름 20) 기준 치수 탐색. 평면 모델 + 슬라이더 머리 장애물 + 링 앞면."""
import itertools, math

W0, WT = 10.0, 4.0
RING_FACE = -14.0
EAR_BACK, EAR_FRONT, EAR_R = -10.0, 5.0, 15.0     # 슬라이더 귀 영역 (S 기준 X, 반지름)

def centerline(s, Rt, d0):
    # 방향각 d(s) = d0 - s/Rt (d0 [rad], 음수 = 축 쪽)
    n = 40
    x = y = 0.0
    ds = s / n
    for k in range(n):
        d = d0 - (k + 0.5) * ds / Rt
        x += math.cos(d) * ds; y += math.sin(d) * ds
    return x, y, d0 - s / Rt

def width(s, Lt):
    return WT + (W0 - WT) * (1 - s / Lt) ** 1.5

def tine_inner(Hr, Rt, Lt, d0, phi, n=50):
    pts = []
    for k in range(n + 1):
        s = Lt * k / n
        x, y, d = centerline(s, Rt, d0 + math.radians(phi))
        w = width(s, Lt)
        pts.append((x + math.sin(d) * w / 2, Hr + y - math.cos(d) * w / 2))
    tipx, tipy, _ = centerline(Lt, Rt, d0 + math.radians(phi))
    return pts, (tipx, Hr + tipy)

def solve_d0(Hr, Rt, Lt, rtip=6.0):
    lo, hi = -1.2, 1.2
    f = lambda d0: Hr + centerline(Lt, Rt, d0)[1] - rtip
    for _ in range(60):
        mid = (lo + hi) / 2
        if f(mid) < 0: lo = mid
        else: hi = mid
    return (lo + hi) / 2

def link_options(Hr, Rt, d0, Ll_list, rs_list, sq_list, off_list):
    out = []
    for sq, off, Ll, rs in itertools.product(sq_list, off_list, Ll_list, rs_list):
        px, py, d = centerline(sq, Rt, d0)
        qx = px - math.sin(d) * (-off) * -1 if False else px + (-math.sin(d)) * off * 1
        # 바깥 법선 = (-sin d, cos d); off<0 -> 안쪽
        qx = px + (-math.sin(d)) * off
        qy = py + math.cos(d) * off
        xs = []
        ok = True
        for phi in range(0, 51, 5):
            p = math.radians(phi)
            X = qx * math.cos(p) - qy * math.sin(p)
            R = Hr + qx * math.sin(p) + qy * math.cos(p)
            dr = R - rs
            if Ll * Ll < dr * dr + 36:
                ok = False; break
            xs.append(X - math.sqrt(Ll * Ll - dr * dr))
        if not ok: continue
        if all(xs[i] < xs[i + 1] for i in range(len(xs) - 1)) and xs[-1] - xs[0] >= 13:
            out.append((xs[-1] - xs[0], sq, off, Ll, rs, xs))
    return sorted(out, key=lambda r: -r[0])

def r_cap(Hr, Rt, Lt, d0, phi, S_x, xmax):
    pts, tip = tine_inner(Hr, Rt, Lt, d0, phi)
    best = 0; bx = 0
    for k in range(0, int(xmax * 2)):
        xc = k * 0.5
        dmin = min(math.hypot(px - xc, pr) for px, pr in pts)
        dmin = min(dmin, xc - RING_FACE)
        if xc > S_x + EAR_FRONT:
            dmin = min(dmin, xc - (S_x + EAR_FRONT))
        else:
            dmin = 0
        if dmin > best: best, bx = dmin, xc
    return best, bx, tip

R_OBJ = 20.0
rows = []
for Hr, Lt, Rt in itertools.product((24, 26, 28, 30), (60, 66, 72), (60, 80, 110)):
    d0 = solve_d0(Hr, Rt, Lt)
    opts = link_options(Hr, Rt, d0, (24, 28, 32, 36, 40), (12, 14), (24, 28, 32, 36, 40), (-6, -4, -2, 0, 4))
    if not opts: continue
    stroke, sq, off, Ll, rs, xs = opts[0]
    # 각도 phi 0..50 (5 간격) -> S_x
    res = []
    for i, phi in enumerate(range(0, 51, 5)):
        S = xs[i]
        rc, bx, tip = r_cap(Hr, Rt, Lt, d0, phi, S, Lt + 5)
        # 입구 반지름: 손가락 끝 평면에서
        pts, tip2 = tine_inner(Hr, Rt, Lt, d0, phi)
        mouth = tip2[1] - width(Lt, Lt) / 2
        res.append((phi, rc, bx, mouth, S))
    # 조건: 닫힘에서 rc <= 17 (반지름 20 구를 조일 수 있음), 어느 phi 에서 rc>=24 와 mouth>=24 동시
    closed_ok = res[0][1] <= 17
    open_ok = any(r[1] >= 24 and r[3] >= 24 for r in res)
    # 구(20) 가 조여지는 각: rc 가 처음 20 을 넘는 phi
    hold = next((r[0] for r in res if r[1] >= 20), None)
    if closed_ok and open_ok:
        rows.append((Hr, Lt, Rt, d0, (sq, off, Ll, rs, stroke), res, hold))
rows.sort(key=lambda r: (r[0], r[1]))
for Hr, Lt, Rt, d0, lk, res, hold in rows[:12]:
    print("CFG Hr%d Lt%d Rt%d d0 %.1f° link(sq%d off%d Ll%d rs%d stroke %.1f) hold@%s" % (Hr, Lt, Rt, math.degrees(d0), lk[0], lk[1], lk[2], lk[3], lk[4], hold))
    print("   ", " | ".join("φ%d cap%.0f mouth%.0f" % (r[0], r[1], r[3]) for r in res if r[0] in (0, 10, 20, 30, 40, 50)))
print("n", len(rows))
