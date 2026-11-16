# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — 순수 파이썬 순기구학(FK)  (PRD-12 §11, FreeCAD 불필요)

용도
  - FreeCAD 개념 Assembly(arm-concept.FCStd)의 TCP 좌표와 교차 검증
  - 이후 IK 작업의 입력(관절 0점·부호·링크 파라미터 정의)
  - 의존성 없음 (표준 라이브러리만 사용)

좌표계 / 규칙 (PRD-12 §11 과 동일)
  World : 원점 = ROV 본체 중심, X = 전방, Y = 왼쪽, Z = 위쪽 (오른손 좌표계)
  Mount : 본체 하단 장착점 M = (mount_x, 0, -hull_d/2). 로봇팔은 M 아래로 매달린다.
  J1    : 회전축 +Z (월드 위쪽), 각 q1 은 오른손 법칙 = 위에서 볼 때 반시계가 +
  J2    : 회전축 +Y (J1 회전 후 프레임), q2 > 0 이면 L2 가 아래로 (X → -Z)
  J3    : J2 와 평행한 +Y 축, q3 > 0 이면 L3 가 L2 에 대해 아래로 접힘
  J4    : 그리퍼 개폐 전용(손목 회전 아님), 위치 FK/IK 에 포함하지 않음. 개폐각은 TCP 위치에 들어가지 않는다
          (TCP = 닫힘 자세 패드 중심, 개구가 커지면 접촉점은 이 점에서 벗어남)

사슬
  T_tcp = Tr(M) · Rz(q1) · Tr(j2_off_x, j2_off_y, -l1_drop) · Ry(q2)
          · Tr(l2_len, j3_off_y, 0) · Ry(q3) · Tr(l3_len, 0, 0)          ← wrist (공구 장착점)
          · Tr(tcp_off, tcp_off_y, tcp_off_z)                             ← TCP = 두 손가락 패드 사이 파지 중심 (A4: z 옵셋 추가)
  Ry(θ) = [[cos,0,sin],[0,1,0],[-sin,0,cos]]  (X 축이 (cos, 0, -sin) 으로 → +θ 에서 아래로)

사용
  python arm_fk.py 45 30 60          # q1 q2 q3 [deg]
"""
import math
import sys

# 기본 파라미터 — arm-concept.FCStd 의 Params 시트 초기값과 같아야 한다 (상태: 모두 ASSUMED, hull 은 GIVEN)
DEFAULT_PARAMS = dict(
    hull_d=120.0, hull_len=300.0, mount_x=50.0,
    l1_drop=113.8, j2_off_x=0.0, j2_off_y=0.0,          # A2: l1_drop 은 하우징 배치에서 도출 (base_t+서비스 틈+...)
    l2_len=70.0, j3_off_y=-11.4, l3_len=70.0,           # A2: j3_off_y = j3_boss_sign(−1) × 층 간격 11.4
    tcp_off=50.0, tcp_off_y=11.4, tcp_off_z=10.0,       # A4: tcp_off_z = grip_cd/2 (파지 중심, 평면 내). A2: tcp_off_y = j4_boss_sign(+1) × 층 간격 11.4 (합계 옆 편차 0)
    j1_min=-90.0, j1_max=90.0, j2_min=0.0, j2_max=90.0, j3_min=0.0, j3_max=135.0,
)


def clamp(v, lo, hi):
    return min(max(v, lo), hi)


def _mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def _tr(x, y, z):
    return [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]]


def _rz(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


def _ry(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]]


def _pos(m):
    return (m[0][3], m[1][3], m[2][3])


def fk(q1, q2, q3, params=None, clamp_angles=True):
    """관절각 [deg] → 각 프레임 원점의 월드 좌표 [mm].

    반환: dict(angles=(유효 q1,q2,q3), mount, j1, j2, j3, wrist, tcp, reach_r, depth_below_mount, tcp_dir)
      reach_r  = J1 축에서 TCP 까지의 수평 거리 (J1 프레임 기준)
      depth_below_mount = 장착점 아래로 내려간 깊이 (양수 = 아래)
      tcp_dir  = L3 방향 단위벡터 (월드), 그리퍼 접근 방향
    """
    p = dict(DEFAULT_PARAMS)
    if params:
        p.update(params)
    if clamp_angles:
        q1 = clamp(q1, p["j1_min"], p["j1_max"])
        q2 = clamp(q2, p["j2_min"], p["j2_max"])
        q3 = clamp(q3, p["j3_min"], p["j3_max"])
    t = _tr(p["mount_x"], 0.0, -p["hull_d"] / 2.0)
    mount = _pos(t)
    t = _mul(t, _rz(q1))
    j1 = _pos(t)
    t = _mul(_mul(t, _tr(p["j2_off_x"], p["j2_off_y"], -p["l1_drop"])), _ry(q2))
    j2 = _pos(t)
    t = _mul(_mul(t, _tr(p["l2_len"], p["j3_off_y"], 0.0)), _ry(q3))
    j3 = _pos(t)
    t = _mul(t, _tr(p["l3_len"], 0.0, 0.0))
    wrist = _pos(t)
    direction = (t[0][0], t[1][0], t[2][0])
    t = _mul(t, _tr(p["tcp_off"], p["tcp_off_y"], p["tcp_off_z"]))
    tcp = _pos(t)
    dx, dy = tcp[0] - j1[0], tcp[1] - j1[1]
    return dict(angles=(q1, q2, q3), mount=mount, j1=j1, j2=j2, j3=j3, wrist=wrist, tcp=tcp,
                reach_r=math.hypot(dx, dy), depth_below_mount=mount[2] - tcp[2], tcp_dir=direction)


def fmt(v):
    return "(" + ", ".join("{:9.3f}".format(x) for x in v) + ")"


if __name__ == "__main__":
    q = [float(a) for a in sys.argv[1:4]] if len(sys.argv) >= 4 else [0.0, 30.0, 60.0]
    r = fk(*q)
    print("q (clamped) =", tuple(round(a, 3) for a in r["angles"]))
    for k in ("mount", "j1", "j2", "j3", "wrist", "tcp"):
        print("{:6s} {}".format(k, fmt(r[k])))
    print("reach_r = {:.3f}   depth_below_mount = {:.3f}   L3 dir = {}".format(
        r["reach_r"], r["depth_below_mount"], fmt(r["tcp_dir"])))
