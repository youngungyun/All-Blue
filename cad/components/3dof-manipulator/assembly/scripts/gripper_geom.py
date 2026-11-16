# -*- coding: utf-8 -*-
"""그리퍼(J4) 정적 모양 함수 (FreeCAD Part). build-arm-mg996r-v7.py 와 explore-gripper.py 가 쓴다.
좌표: L3 프레임 방향, 평면 = x(앞) - z(옆), 두께 방향 = y. 극각 θ = x 축에서 z 축 쪽으로 (x = r cosθ, z = r sinθ). 회전축(핀)이 원점.
움직이는 손가락 A: 원점 = 서보 핀 축, 손가락 중심선은 +x 로 출발해 +z(가운데선 쪽)로 휜다. 손가락 B 는 가운데선(z = gd/2)에 대한 거울상.
기어 조각: 두 손가락 뿌리의 부채꼴 이빨이 맞물려 서보 하나로 대칭 개폐 (A 가 +α 돌면 B 가 -α)."""
import math

import FreeCAD as App
import Part

V = App.Vector


def _inv(a):
    return math.tan(a) - a


def _pt(r, th, y):
    return V(r * math.cos(th), y, r * math.sin(th))


def _extrude_poly(pts, y0, h):
    w = Part.makePolygon(pts + [pts[0]])
    return Part.Face(w).extrude(V(0, h, 0))


def gear_full(rp, m, Z, phi0, y0, h, backlash=0.2, pa_deg=20.0, n=7):
    """인벌루트 평기어 전체 (이빨 Z 개, 중심 원점, y0 ~ y0+h). phi0 = 첫 이빨 중심각 [rad]"""
    pa = math.radians(pa_deg)
    rb = rp * math.cos(pa)
    ra = rp + m
    rf = rp - 1.25 * m
    half = (math.pi * m / 2 - backlash) / (2 * rp)

    def th(r):
        r = max(r, rb)
        return half + _inv(pa) - _inv(math.acos(rb / r))

    pts = []
    for i in range(Z):
        c = phi0 + i * 2 * math.pi / Z
        for k in range(n + 1):
            r = rf + (ra - rf) * k / n
            pts.append(_pt(r, c - th(r), y0))
        for k in range(3):
            pts.append(_pt(ra, c - th(ra) + 2 * th(ra) * (k + 1) / 4, y0))
        for k in range(n, -1, -1):
            r = rf + (ra - rf) * k / n
            pts.append(_pt(r, c + th(r), y0))
        cn = c + 2 * math.pi / Z
        for k in range(1, 3):
            pts.append(_pt(rf, c + th(rb) + (cn - th(rb) - (c + th(rb))) * k / 3, y0))
    return _extrude_poly(pts, y0, h)


def pie(R, th1, th2, y0, h, n=30):
    pts = [V(0, y0, 0)] + [_pt(R, th1 + (th2 - th1) * k / n, y0) for k in range(n + 1)]
    return _extrude_poly(pts, y0, h)


def gear_sector(rp, m, Z, phi0, th1, th2, y0, h, backlash=0.2):
    return gear_full(rp, m, Z, phi0, y0, h, backlash).common(pie(rp + m + 3, th1, th2, y0 - 1, h + 2))


def finger(Rf, Lf, w0, wt, y0, h, n=60):
    """안쪽(중심 +z 쪽)으로 휜 호 모양 손가락. 뿌리 폭 w0 -> 끝 폭 wt, 끝은 둥글다. 원점에서 +x 방향으로 출발."""
    cz = Rf

    def P(s):
        a = s / Rf
        return (Rf * math.sin(a), Rf * (1 - math.cos(a)), a)

    def width(s):
        u = 1 - s / Lf
        return wt + (w0 - wt) * (u ** 1.5)

    outer, inner = [], []
    for k in range(n + 1):
        s = Lf * k / n
        x, z, a = P(s)
        nx, nz = -math.sin(a), math.cos(a)           # 곡률 중심 쪽 단위 법선
        w = width(s)
        outer.append(V(x - nx * w / 2, y0, z - nz * w / 2))
        inner.append(V(x + nx * w / 2, y0, z + nz * w / 2))
    x, z, a = P(Lf)
    rt = wt / 2
    cap = []
    tx, tz = math.cos(a), math.sin(a)                  # 끝에서의 접선 방향
    nx, nz = -math.sin(a), math.cos(a)                 # 곡률 중심 쪽 법선
    for k in range(1, 8):
        ph = math.pi * k / 8                           # 바깥(-n) -> 앞(t) -> 안쪽(+n)
        cap.append(V(x + rt * (-nx * math.cos(ph) + tx * math.sin(ph)), y0, z + rt * (-nz * math.cos(ph) + tz * math.sin(ph))))
    pts = outer + cap + inner[::-1]
    return _extrude_poly(pts, y0, h)


def pad_pocket(Rf, Lf, w0, wt, s1, s2, depth, y0, h, n=20):
    """실리콘 패드 홈: 안쪽 면(곡률 중심 쪽)에서 depth 만큼 판 띠 (s1 ~ s2 [mm], 호 길이 기준), 높이 방향 y0 ~ y0+h."""
    def width(s):
        u = 1 - s / Lf
        return wt + (w0 - wt) * (u ** 1.5)

    inner_edge, deep = [], []
    for k in range(n + 1):
        s = s1 + (s2 - s1) * k / n
        a = s / Rf
        x, z = Rf * math.sin(a), Rf * (1 - math.cos(a))
        nx, nz = -math.sin(a), math.cos(a)
        w = width(s)
        inner_edge.append(V(x + nx * (w / 2 + 1.0), y0, z + nz * (w / 2 + 1.0)))
        deep.append(V(x + nx * (w / 2 - depth), y0, z + nz * (w / 2 - depth)))
    return _extrude_poly(inner_edge + deep[::-1], y0, h)


def tip_point(Rf, Lf):
    a = Lf / Rf
    return Rf * math.sin(a), Rf * (1 - math.cos(a))


def close_angle(Rf, Lf, gd, wt, gap=1.0):
    """손가락 끝이 가운데선 z = gd/2 에서 gap 만큼 띄워 닿는 A 의 회전각 [deg] (+ = 벌어지는 방향, x -> -z)."""
    xt, zt = tip_point(Rf, Lf)
    target = gd / 2 - wt / 2 - gap / 2
    lo, hi = -30.0, 80.0
    f = lambda al: zt * math.cos(math.radians(al)) - xt * math.sin(math.radians(al)) - target
    for _ in range(60):
        mid = (lo + hi) / 2
        if f(lo) * f(mid) <= 0:
            hi = mid
        else:
            lo = mid
    return (lo + hi) / 2
