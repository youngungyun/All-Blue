# -*- coding: utf-8 -*-
"""3지 갈고리 그리퍼(오렌지 껍질형) 정적 모양 함수 (FreeCAD Part). build-arm-mg996r-v7.py 가 쓴다.
손가락 로컬 좌표 (X, r, t) = FreeCAD (x, y, z): X = 갈고리 축 방향(앞 +), r = 축에서 바깥쪽 반지름 방향, t = 접선(두께) 방향.
힌지 H = (0, Hr, 0). 손가락은 힌지에서 +X 로 출발해 축 쪽(-r)으로 휜다. 닫힘 = 회전각 0, 벌어짐 = z 축 둘레 +CCW (끝이 +r 쪽으로)."""
import math

import FreeCAD as App
import Part

V = App.Vector


def _poly_solid(pts2, t0, t1):
    pts = [V(x, y, t0) for x, y in pts2]
    f = Part.Face(Part.makePolygon(pts + [pts[0]]))
    return f.extrude(V(0, 0, t1 - t0))


def _cyl_z(x, y, r, t0, t1):
    return Part.makeCylinder(r, t1 - t0, V(x, y, t0), V(0, 0, 1))


def width(s, Lt, w0, wt):
    return wt + (w0 - wt) * (1 - s / Lt) ** 1.5


def centerline(s, Rt):
    a = s / Rt
    return Rt * math.sin(a), -Rt * (1 - math.cos(a)), a      # a = 아래(축 쪽)로 꺾인 각


def tine_outline(Rt, Lt, w0, wt, n=48):
    outer, inner = [], []
    for k in range(n + 1):
        s = Lt * k / n
        x, y, a = centerline(s, Rt)
        nx, ny = math.sin(-a), -math.cos(-a)      # 안쪽(축 쪽) 법선 (방향각 d = -a)
        w = width(s, Lt, w0, wt)
        inner.append((x + nx * w / 2, y + ny * w / 2))
        outer.append((x - nx * w / 2, y - ny * w / 2))
    x, y, a = centerline(Lt, Rt)
    rt = wt / 2
    d = -a
    tx, ty = math.cos(d), math.sin(d)
    nx, ny = math.sin(d), -math.cos(d)
    cap = []
    for k in range(1, 8):
        ph = math.pi * k / 8                       # 바깥(-n) -> 앞(t) -> 안쪽(+n)
        cap.append((x + rt * (-nx * math.cos(ph) + tx * math.sin(ph)), y + rt * (-ny * math.cos(ph) + ty * math.sin(ph))))
    return outer + cap + inner[::-1]


def tine(Rt, Lt, w0, wt, tb, root_r, sq, off, tab_t, tab_r, pad_depth, pad_t, hole_d, d0_deg=0.0):
    """한 손가락 (힌지 원점). 몸통 두께 tb, 레버 판 두께 tab_t, 힌지/연결점 구멍, 안쪽 패드 홈. 반환: (shape, Q=(qx, qy))"""
    body = _poly_solid(tine_outline(Rt, Lt, w0, wt), -tb / 2, tb / 2)
    body = body.fuse(_cyl_z(0, 0, root_r, -tb / 2, tb / 2))
    # 레버 판: 중심선 위 점 P(sq) 에서 안쪽으로 off 만큼 떨어진 Q 까지
    px, py, a = centerline(sq, Rt)
    d = -a
    nx, ny = math.sin(d), -math.cos(d)
    qx, qy = px + nx * (-off), py + ny * (-off)     # off < 0 이면 안쪽(축 쪽)... 아래에서 부호 정리
    qx, qy = px - nx * off, py - ny * off           # off = -4 -> 안쪽(+n)으로 4
    ux, uy = qx - px, qy - py
    L = math.hypot(ux, uy) or 1.0
    ux, uy = ux / L, uy / L
    wx, wy = -uy, ux
    hw = 3.0
    rect = [(px + wx * hw, py + wy * hw), (qx + wx * hw, qy + wy * hw), (qx - wx * hw, qy - wy * hw), (px - wx * hw, py - wy * hw)]
    tab = _poly_solid(rect, -tab_t / 2, tab_t / 2).fuse(_cyl_z(qx, qy, tab_r, -tab_t / 2, tab_t / 2))
    # 패드 홈: 안쪽 면에서 pad_depth 만큼 (레버 판을 붙이기 전에 몸통에만 판다)
    s1, s2 = 0.25 * Lt, 0.65 * Lt
    ie, de = [], []
    for k in range(21):
        s = s1 + (s2 - s1) * k / 20
        x, y, aa = centerline(s, Rt)
        dd = -aa
        mx, my = math.sin(dd), -math.cos(dd)
        w = width(s, Lt, w0, wt)
        ie.append((x + mx * (w / 2 + 1.0), y + my * (w / 2 + 1.0)))
        de.append((x + mx * (w / 2 - pad_depth), y + my * (w / 2 - pad_depth)))
    body = body.cut(_poly_solid(ie + de[::-1], -pad_t / 2, pad_t / 2))
    sh = body.fuse(tab)
    sh = sh.cut(_cyl_z(0, 0, hole_d / 2, -tb, tb)).cut(_cyl_z(qx, qy, hole_d / 2, -tb, tb))
    sh = sh.removeSplitter()
    if d0_deg:
        sh.rotate(V(0, 0, 0), V(0, 0, 1), d0_deg)       # 닫힘 자세에서 손가락 끝이 반지름 약 6 에 오도록 힌지 둘레로 미리 돌려 둠
        c, s_ = math.cos(math.radians(d0_deg)), math.sin(math.radians(d0_deg))
        qx, qy = qx * c - qy * s_, qx * s_ + qy * c
    return sh, (qx, qy)


def link_plates(Ll, bw, thick, gap_half, hole_d):
    """연결 링크: 두 장(접선 방향 ±(gap_half ~ gap_half + thick)), 원점(슬라이더 쪽 핀)에서 +X 로 Ll, 끝에 Q 핀 구멍."""
    solids = []
    for sg in (1, -1):
        t0, t1 = (gap_half, gap_half + thick) if sg > 0 else (-gap_half - thick, -gap_half)
        bar = _poly_solid([(0, -bw / 2), (Ll, -bw / 2), (Ll, bw / 2), (0, bw / 2)], t0, t1)
        bar = bar.fuse(_cyl_z(0, 0, bw / 2, t0, t1)).fuse(_cyl_z(Ll, 0, bw / 2, t0, t1))
        bar = bar.cut(_cyl_z(0, 0, hole_d / 2, t0 - 1, t1 + 1)).cut(_cyl_z(Ll, 0, hole_d / 2, t0 - 1, t1 + 1))
        solids.append(bar)
    return solids[0].fuse(solids[1]).removeSplitter()


def solve_stroke(Hr, qx, qy, Ll, rs, phis):
    """각 힌지 회전각 phi [deg] 에서 슬라이더 클레비스 핀 S 의 X (힌지 기준)를 구한다. (Q 보다 뒤쪽 해)"""
    out = []
    for ph in phis:
        p = math.radians(ph)
        X = qx * math.cos(p) - qy * math.sin(p)
        R = Hr + qx * math.sin(p) + qy * math.cos(p)
        dr = R - rs
        out.append(X - math.sqrt(Ll * Ll - dr * dr))
    return out


def tine_lever(Rt, Lt, w0, wt, tb, root_r, e, a0_deg, lev_w, tab_r, pad_depth, pad_t, hole_d, d0_deg=0.0):
    """링크를 바깥으로 뺀 손가락: 몸통(안쪽으로 휜 얇은 손가락, 힌지 원점) + 힌지 뒤쪽 레버(길이 e, 방향 a0: +X 에서 CCW).
    레버 끝 Q = (e cos a0, e sin a0) = 링크 연결점 (닫힘 자세). 반환: (shape, Q)"""
    body = _poly_solid(tine_outline(Rt, Lt, w0, wt), -tb / 2, tb / 2).fuse(_cyl_z(0, 0, root_r, -tb / 2, tb / 2))
    s1, s2 = 0.25 * Lt, 0.65 * Lt
    ie, de = [], []
    for k in range(21):
        s = s1 + (s2 - s1) * k / 20
        x, y, aa = centerline(s, Rt)
        dd = -aa
        mx, my = math.sin(dd), -math.cos(dd)
        w = width(s, Lt, w0, wt) if False else width(s, Lt, w0, wt)
        ie.append((x + mx * (w / 2 + 1.0), y + my * (w / 2 + 1.0)))
        de.append((x + mx * (w / 2 - pad_depth), y + my * (w / 2 - pad_depth)))
    body = body.cut(_poly_solid(ie + de[::-1], -pad_t / 2, pad_t / 2))
    if d0_deg:
        body.rotate(V(0, 0, 0), V(0, 0, 1), d0_deg)
    a = math.radians(a0_deg)
    ux, uy = math.cos(a), math.sin(a)
    qx, qy = e * ux, e * uy
    wx, wy = -uy, ux
    hw = lev_w / 2
    rect = [(wx * hw, wy * hw), (qx + wx * hw, qy + wy * hw), (qx - wx * hw, qy - wy * hw), (-wx * hw, -wy * hw)]
    lever = _poly_solid(rect, -tb / 2, tb / 2).fuse(_cyl_z(qx, qy, tab_r, -tb / 2, tb / 2))
    sh = body.fuse(lever)
    sh = sh.cut(_cyl_z(0, 0, hole_d / 2, -tb, tb)).cut(_cyl_z(qx, qy, hole_d / 2, -tb, tb))
    return sh.removeSplitter(), (qx, qy)


def ear_pair(Hr, xb0, xb1, xf, rin, rout, t_in, t_out, hole_d, sleeve_r=3.4):
    """손가락 힌지 귀 한 쌍 (접선 방향 t = ±(t_in ~ t_out)). L 자: 뒤쪽 벽 부분(X xb0~xb1, r 0~rout) + 힌지 쪽 팔(X xb1-1~xf, r rin~rout)
    + 힌지 둥근 끝 + 손가락 몸통과의 틈을 채우는 스페이서(t 4.2 ~ t_in)."""
    out = None
    for sg in (1, -1):
        t0, t1 = (t_in, t_out) if sg > 0 else (-t_out, -t_in)
        back = Part.makeBox(xb1 - xb0, rout, t1 - t0, V(xb0, 0, t0))
        arm = Part.makeBox(xf - xb1 + 1, rout - rin, t1 - t0, V(xb1 - 1, rin, t0))
        e = back.fuse(arm).fuse(_cyl_z(0, Hr, 5.0, t0, t1))
        sp0, sp1 = (4.2, t_in + 0.5) if sg > 0 else (-t_in - 0.5, -4.2)
        e = e.fuse(_cyl_z(0, Hr, sleeve_r, sp0, sp1))
        out = e if out is None else out.fuse(e)
    return out.cut(_cyl_z(0, Hr, hole_d / 2, -t_out - 1, t_out + 1))
