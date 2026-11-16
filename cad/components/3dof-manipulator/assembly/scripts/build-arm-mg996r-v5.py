# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 v5 — v4 와 같은 구조, 스페이서 외경만 Ø14 -> Ø17 (링크 회전판에 접착할 면적 증가). v4 파일은 수정하지 않음 (FreeCADCmd, 새 파일 한 번만: components/arm/version 5/arm-mg996r-v5.FCStd)

목적: arm-mockup / arm-motorcase-adj 를 장기적으로 대체. MG90S 파일은 전혀 참조하지 않는다.
  1) 관절 회전 확인: 회전판·볼트 머리·허브가 전 회전 범위에서 서로 걸리지 않도록 층 간격(rotor_gap)을 둔다.
  2) 실제 부착: 하우징 허브(M3 볼트 4 + 너트 홈)에 고정판을 볼트(머리+와셔는 판 바깥쪽)로 체결. 볼트·와셔 모델 포함.
  3) 링크 재사용: 표준 링크 LINK(len) = [회전판 끝 | 막대 | 고정판 끝] 한 종류, 길이 len 만 다름. L2, L3 는 같은 형상(L3 는 X 둘레 180° 뒤집어 사용).
     J1 직각 브래킷, 기저 고정판 S1 은 같은 인터페이스(회전판 끝, 고정판 끝)를 쓴다.
  하우징 = motor-case-v3.FCStd 의 Housing_Body / Housing_Lid 를 App::Link (복제 아님). 허브 값은 `motor_case_v3#Parameters.*` 를 mc_* alias 로 읽는다.

하우징 프레임: Z_h = 출력축 방향(앞면 Z_h=0, 핀은 −Z_h 로 나감, 모터·뒷면은 +Z_h), X_h = 폭(축 X_h = mc_axis_x), Y_h = 높이(허브 볼트 열 ±mc_hole_y).
층(월드 Y, J2/J3 프레임): H2 앞면 y=0 | S2 y 0~4 | 간격 4.5 | R2/L2 판 y 8.5~12.5 (= S3 와 같은 층), 회전판 보스는 바깥쪽(y 12.5~20.5) | H3 앞면 y=12.5 (몸통 y>12.5) | R3/L3 판 y 0~4, 보스 y −8~0.
"""
import os

import FreeCAD as App

V = App.Vector
OUT = r"C:\geonhee\AllBlue\cad\components\arm\version 5\arm-mg996r-v5.FCStd"
MC = r"C:\geonhee\AllBlue\cad\components\motor-case\version 5\motor-case-v5.FCStd"
if os.path.exists(OUT):
    raise RuntimeError("이미 파일이 있습니다. 덮어쓰지 않습니다: " + OUT)

mc = App.openDocument(MC)
mc.recompute()
doc = App.newDocument("arm_mg996r_v5")
doc.saveAs(OUT)          # 외부 문서 링크는 문서가 먼저 저장돼 있어야 만들 수 있다
sh = doc.addObject("Spreadsheet::Sheet", "Params"); sh.Label = "Params"
for c, t in zip("ABCDEF", ("이름", "값", "단위", "상태", "출처", "설명")):
    sh.set(c + "1", "'" + t); sh.setStyle(c + "1", "bold")
COL = {"POSE": (0.85, 0.80, 1.0), "GIVEN": (0.80, 0.88, 1.0), "CALC": (0.88, 0.88, 0.88), "ASSUMED": (1.0, 0.95, 0.65), "TBD": (1.0, 0.78, 0.78), "LINK": (0.75, 0.95, 0.95)}
MCP = "motor_case_v5#Parameters."
ROWS = [
    ("--- 관절각 (여기 값만 바꿈) ---",),
    ("j1_deg", "=0 deg", "deg", "POSE", "사용자", "J1 요 (수직축)"),
    ("j2_deg", "=45 deg", "deg", "POSE", "사용자", "J2 어깨 피치 (0 = 링크가 +X 수평, + = 아래로)"),
    ("j3_deg", "=45 deg", "deg", "POSE", "사용자", "J3 팔꿈치 피치 (J2 프레임 기준 상대각)"),
    ("--- 관절 범위 (PRD-00, ASSUMED) ---",),
    ("j1_min", "=-90 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""), ("j1_max", "=90 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""),
    ("j2_min", "=0 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""), ("j2_max", "=90 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""),
    ("j3_min", "=0 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""), ("j3_max", "=135 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""),
    ("j1_eff", "=min(max(j1_deg; j1_min); j1_max)", "deg", "CALC", "계산", "범위 안으로 자른 값"),
    ("j2_eff", "=min(max(j2_deg; j2_min); j2_max)", "deg", "CALC", "계산", ""),
    ("j3_eff", "=min(max(j3_deg; j3_min); j3_max)", "deg", "CALC", "계산", ""),
    ("--- motor-case-v3 에서 링크로 읽는 값 ---",),
    ("mc_axis_x", "=" + MCP + "ServoAxisX", "mm", "LINK", "motor-case-v3", "출력축의 X_h 위치"),
    ("mc_w", "=" + MCP + "Width", "mm", "LINK", "motor-case-v3", "본체 폭 X_h"),
    ("mc_depth", "=" + MCP + "Depth", "mm", "LINK", "motor-case-v3", "본체 깊이 Z_h (뚜껑 제외)"),
    ("mc_lid_t", "=" + MCP + "LidThickness", "mm", "LINK", "motor-case-v3", "뚜껑 판 두께 (몸통 뒤로 튀어나옴)"),
    ("mc_h", "=" + MCP + "Height", "mm", "LINK", "motor-case-v3", "본체 높이 Y_h"),
    ("mc_hub_t", "=" + MCP + "HubThickness", "mm", "LINK", "motor-case-v3", "허브 판 두께"),
    ("mc_hub_prot", "=" + MCP + "HubProtrusion", "mm", "LINK", "motor-case-v3", "허브가 나온 길이"),
    ("mc_hub_len", "=" + MCP + "HubLength", "mm", "LINK", "motor-case-v3", "허브 X 길이"),
    ("mc_hub_cx", "=" + MCP + "HubCenterX", "mm", "LINK", "motor-case-v3", "허브 X 중심"),
    ("mc_hole_y", "=" + MCP + "HubHoleY", "mm", "LINK", "motor-case-v3", "볼트 구멍 |Y_h|"),
    ("mc_hole_x1", "=" + MCP + "HubHoleX1", "mm", "LINK", "motor-case-v3", "볼트 구멍 X_h 1"),
    ("mc_hole_x2", "=" + MCP + "HubHoleX2", "mm", "LINK", "motor-case-v3", "볼트 구멍 X_h 2"),
    ("mc_m3_d", "=" + MCP + "M3HoleDiameter", "mm", "LINK", "motor-case-v3", "M3 구멍 지름"),
    ("mc_nut_af", "=" + MCP + "M3NutAcrossFlats", "mm", "LINK", "motor-case-v3", "M3 너트 대변 (링크 보스의 고정나사 너트 홈에도 사용)"),
    ("mc_nut_depth", "=" + MCP + "M3NutDepth", "mm", "LINK", "motor-case-v3", "M3 너트 홈 깊이"),
    ("--- 고정판 외곽 (하우징 프레임, 계산) ---",),
    ("pl_x0", "=mc_hub_cx - mc_hub_len / 2", "mm", "CALC", "계산", "고정판 X_h 시작"),
    ("pl_x1", "=mc_hub_cx + mc_hub_len / 2", "mm", "CALC", "계산", "고정판 X_h 끝"),
    ("pl_hy", "=mc_h / 2 + mc_hub_prot", "mm", "CALC", "계산", "고정판 Y_h 반폭 (= 허브 바깥 끝)"),
    ("--- 표준 링크 · 층 (ASSUMED) ---",),
    ("link_t", "=4 mm", "mm", "ASSUMED", "허브 판 두께와 동일", "링크 판 두께"),
    ("link_w", "=16 mm", "mm", "ASSUMED", "A3 와 동일", "링크 막대 폭"),
    ("bolt_head_h", "=3 mm", "mm", "ASSUMED", "M3 둥근머리 높이 (표준 ~2.4~3)", "볼트 머리 높이"),
    ("bolt_head_d", "=5.5 mm", "mm", "ASSUMED", "M3 둥근머리 지름", "볼트 머리 지름"),
    ("washer_d", "=7 mm", "mm", "ASSUMED", "M3 와셔 DIN125", "와셔 외경"),
    ("washer_t", "=0.5 mm", "mm", "ASSUMED", "M3 와셔 두께", "와셔 두께"),
    ("rotor_gap", "=bolt_head_h + washer_t + 1 mm", "mm", "CALC", "머리 + 와셔 + 여유 1.0", "고정판 바깥면 ~ 회전판 안쪽면 간격 (볼트 머리가 회전판에 안 닿게)"),
    ("rot_off", "=link_t + rotor_gap", "mm", "CALC", "계산", "하우징 앞면 ~ 회전판 안쪽면"),
    ("hub_r", "=14 mm", "mm", "ASSUMED", "임시", "회전판 원판 반지름"),
    ("boss_r", "=12 mm", "mm", "ASSUMED", "슬릿 클램프 볼트 + 너트 홈이 들어갈 크기", "회전판 보스(슬릿 클램프 + 고정나사 달린 두꺼운 부분) 반지름"),
    ("boss_h", "=8 mm", "mm", "ASSUMED", "너트 홈 대변 5.8 + 벽", "보스 높이 (회전판 바깥쪽으로)"),
    ("slit_w", "=1 mm", "mm", "ASSUMED", "FDM 에서 닫히지 않는 슬릿", "보스 슬릿 폭 (M3 클램프 볼트로 조여 핀을 잡음)"),
    ("cb_x", "=-(pin_hole_d / 2 + (boss_r - pin_hole_d / 2) / 2)", "mm", "CALC", "계산", "클램프 볼트 위치 (핀 구멍과 보스 바깥 사이, 막대 반대쪽 −X)"),
    ("cb_ext", "=sqrt(boss_r * boss_r - cb_x * cb_x)", "mm", "CALC", "계산", "그 위치에서 보스가 클램프 볼트 축 방향으로 가진 반길이"),
    ("head_rec_d", "=bolt_head_d + 0.6 mm", "mm", "CALC", "계산", "클램프 볼트 머리 자리 지름"),
    ("head_rec_depth", "=bolt_head_h + 0.2 mm", "mm", "CALC", "계산", "클램프 볼트 머리 자리 깊이"),
    ("bolt_len", "=10 mm", "mm", "ASSUMED", "고정판 4 + 허브 앞 1.4 + 너트 2.4 + 와셔 0.5 + 여유", "허브 체결 M3 볼트 길이 (머리 아랫면 기준) = M3x10"),
    ("spacer_od", "=14 mm + 3 mm", "mm", "ASSUMED", "v4 Ø14 + 3 (링크 회전판에 접착하는 면적 증가). 고정판 핀 통과 구멍 Ø12 보다 커야 함", "안쪽 정지 스페이서(링) 외경"),
    ("spacer_h", "=rotor_gap - 0.5 mm", "mm", "CALC", "계산", "스페이서 높이 (회전판 안쪽면에 닿고 고정판과는 0.5 mm 띄움)"),
    ("pin_d", "=6 mm", "mm", "GIVEN", "어댑터 핀 Ø6", "출력 핀 지름"),
    ("pin_hole_d", "=6.2 mm", "mm", "ASSUMED", "FDM 여유 0.2", "회전판 핀 구멍 지름 (고정나사로 조임)"),
    ("pin_clear_d", "=12 mm", "mm", "ASSUMED", "임시", "고정판의 핀 통과 구멍 지름"),
    ("pin_out", "=rot_off + link_t + boss_h + 2 mm", "mm", "CALC", "회전판 + 보스 + 여유 2", "하우징 앞면에서 핀이 나와야 하는 길이 (현재 어댑터 핀은 16.7 이므로 더 긴 핀 필요)"),
    ("l2_len", "=100 mm", "mm", "ASSUMED", "임시", "표준 링크 L2 길이 (J2~J3 축 거리)"),
    ("l3_len", "=100 mm", "mm", "ASSUMED", "임시", "표준 링크 L3 길이 (J3 축 ~ 끝 고정판 축)"),
    ("--- 배치 (ASSUMED) ---",),
    ("hull_d", "=60 mm", "mm", "GIVEN", "사용자: 잠수함 원통 외경 6 cm", "잠수함 원통 외경"),
    ("hull_len", "=300 mm", "mm", "ASSUMED", "임시 (실제 길이 미확인)", "잠수함 원통 길이 (X 방향, 중심 x=0)"),
    ("cr_clr", "=0.3 mm", "mm", "ASSUMED", "FDM 여유", "받침대 구멍 ~ 원통 한쪽 틈"),
    ("cr_wall_t", "=4 mm", "mm", "ASSUMED", "임시", "받침대 옆벽·반원 부분 두께"),
    ("cr_t", "=4 mm", "mm", "ASSUMED", "임시", "원통 밑 바닥 판 두께 (원통과 모터 주머니 사이)"),
    ("cr_len", "=70 mm", "mm", "ASSUMED", "임시 (하우징 폭 56.5 보다 길게)", "받침대가 원통을 감싸는 길이 (X 방향, 원통 꼬리 끝에 맞춤)"),
    ("housing_gap", "=3 mm", "mm", "ASSUMED", "임시", "모터 뚜껑 윗면 ~ 바닥 판 아랫면 (뚜껑 열 여유)"),
    ("mount_x", "=hull_len / 2 - cr_len / 2 + mc_axis_x", "mm", "CALC", "계산", "J1 축 X 위치 (하우징 중심이 받침대 길이 중앙 아래)"),
    ("zf1", "=-hull_d / 2 - cr_clr - cr_t - housing_gap - (mc_depth + mc_lid_t)", "mm", "CALC", "계산", "H1 앞면(허브 면) z. 모터 몸통은 이 면 위(+z)로 받침대 주머니 안에 매달리고, 핀은 아래로 나감"),
    ("z_r1", "=zf1 - rot_off - link_t", "mm", "CALC", "계산", "J1 회전판 아랫면 z"),
    ("j2_off_x", "=40 mm", "mm", "ASSUMED", "J1 보스와 H2 허브가 안 겹치도록", "J1 축 ~ J2 축 X 거리 (J1 브래킷 가로 막대 길이)"),
    ("zj2", "=z_r1 - pl_hy - 5 mm", "mm", "CALC", "H2 허브 윗면이 J1 브래킷 가로 막대 아래로 5 mm", "J2 축 z (J1 프레임). 하우징 깊이가 바뀌면 자동 갱신"),
    ("yf2", "=0 mm", "mm", "ASSUMED", "층 배치 기준", "H2 앞면 y"),
    ("yf3", "=yf2 + rot_off + link_t", "mm", "CALC", "계산", "H3 앞면 y (S3 판이 R2/L2 판과 같은 층)"),
    ("--- 검사 (음수면 위반) ---",),
    ("chk_hub_vs_bar", "=z_r1 - (zj2 + pl_hy)", "mm", "CALC", "계산", "H2 허브 윗면 ~ J1 브래킷 가로 막대 아랫면 (> 0)"),
    ("chk_body_vs_boss", "=(z_r1 - boss_h) - (zj2 + mc_h / 2)", "mm", "CALC", "계산", "H2 몸통 윗면 ~ J1 보스 아랫면 (> 0)"),
    ("chk_boss_hub_x", "=j2_off_x - mc_axis_x + pl_x0 - boss_r", "mm", "CALC", "계산", "H2 허브 X 시작 ~ J1 보스 반경 (> 0 이면 X 로 안 겹침)"),
    ("chk_l2_len", "=l2_len - (pl_x1 - pl_x0) / 2 - hub_r", "mm", "CALC", "계산", "J2 원판 끝 ~ S3 판 시작 (> 0 이어야 L2 가 두 조각 안 겹침)"),
]
r = 2
for row in ROWS:
    if len(row) == 1:
        sh.set("A%d" % r, "'" + row[0]); sh.setStyle("A%d" % r, "bold")
    else:
        n, v, u, st, src, desc = row
        sh.set("A%d" % r, "'" + n); sh.set("B%d" % r, v); sh.setAlias("B%d" % r, n)
        sh.set("C%d" % r, "'" + u); sh.set("D%d" % r, "'" + st); sh.set("E%d" % r, "'" + src); sh.set("F%d" % r, "'" + desc)
        sh.setBackground("B%d" % r, COL[st]); sh.setBackground("D%d" % r, COL[st])
    r += 1
doc.recompute()


def part(name, label, base_exprs=None, rot=None, parent=None):
    p = doc.addObject("App::Part", name); p.Label = label
    if rot is not None:
        p.Placement.Rotation = rot
    for k, v in (base_exprs or {}).items():
        p.setExpression(".Placement.Base." + k, v)
    if parent is not None:
        parent.addObject(p)
    return p


def box(parent, name, x, y, z, dx, dy, dz):
    o = doc.addObject("Part::Box", name)
    o.setExpression("Length", dx); o.setExpression("Width", dy); o.setExpression("Height", dz)
    o.setExpression(".Placement.Base.x", x); o.setExpression(".Placement.Base.y", y); o.setExpression(".Placement.Base.z", z)
    parent.addObject(o)
    return o


ROT = {"z": App.Rotation(), "y": App.Rotation(V(1, 0, 0), -90), "x": App.Rotation(V(0, 1, 0), 90)}


def cyl(parent, name, axis, x, y, z, r, h):
    """axis 'x'/'y'/'z': 그 축의 + 방향으로 h, 시작점 (x,y,z)."""
    o = doc.addObject("Part::Cylinder", name)
    o.setExpression("Radius", r); o.setExpression("Height", h)
    o.Placement.Rotation = ROT[axis]
    o.setExpression(".Placement.Base.x", x); o.setExpression(".Placement.Base.y", y); o.setExpression(".Placement.Base.z", z)
    parent.addObject(o)
    return o


def hexp(parent, name, axis, x, y, z, h):
    """M3 너트 홈 육각 기둥 (대변 mc_nut_af, 평평한 면이 ±y), axis 'z' 또는 'x' + 방향으로 h."""
    o = doc.addObject("Part::Prism", name)
    o.Polygon = 6
    o.setExpression("Circumradius", "Params.mc_nut_af / 2 / cos(30 deg)"); o.setExpression("Height", h)
    o.Placement.Rotation = ROT[axis]
    o.setExpression(".Placement.Base.x", x); o.setExpression(".Placement.Base.y", y); o.setExpression(".Placement.Base.z", z)
    parent.addObject(o)
    return o


def solid(parent, name, label, adds, cuts):
    f = adds[0]
    if len(adds) > 1:
        f = doc.addObject("Part::MultiFuse", name + "_Additive"); f.Shapes = adds; parent.addObject(f)
    c = cuts[0]
    if len(cuts) > 1:
        c = doc.addObject("Part::MultiFuse", name + "_Holes"); c.Shapes = cuts; parent.addObject(c)
    o = doc.addObject("Part::Cut", name); o.Base = f; o.Tool = c; o.Label = label
    parent.addObject(o)
    return o


PX = lambda s: "Params." + s
HOLES = [(a, b) for a in ("mc_hole_x1", "mc_hole_x2") for b in (1, -1)]


def s_end_cuts(parent, pre, axis, ox, oy, oz, bolt_rows):
    """고정판 끝의 구멍: 핀 통과 Ø12 + M3 볼트 4. (ox,oy,oz) = 핀 축 위치(축 방향 좌표는 판 시작 −1 mm). bolt_rows(hx, sign) → (x,y,z) 표현식"""
    cuts = [cyl(parent, pre + "_PinClear", axis, ox[0], ox[1], ox[2], "Params.pin_clear_d / 2", "Params.link_t + 2 mm")]
    for i, (hx, sg) in enumerate(HOLES):
        x, y, z = bolt_rows(hx, sg)
        cuts.append(cyl(parent, pre + "_Bolt%d" % (i + 1), axis, x, y, z, "Params.mc_m3_d / 2", "Params.link_t + 2 mm"))
    return cuts


def bolts(parent, name, axis, c_outer, d, pos):
    """볼트 4개(머리·와셔·몸통)를 하나의 고정 솔리드로. c_outer = 고정판 바깥면 좌표(표현식), d = +1/−1 (바깥쪽 방향).
    pos(hx, sg) → 판 평면 내 두 좌표 (a, b)  [axis z: (x,y), axis y: (x,z)]."""
    parts = []
    for i, (hx, sg) in enumerate(HOLES):
        a, b = pos(hx, sg)
        # 와셔 + 머리: 바깥쪽 방향으로 washer_t + bolt_head_h, 몸통: 판+허브 안쪽으로 link_t + mc_hub_t − 0.4
        def mk(nm, rr, start, length):
            xs = {"x": None}
            if axis == "z":
                return cyl(parent, name + nm + str(i), "z", a, b, start, rr, length)
            return cyl(parent, name + nm + str(i), "y", a, start, b, rr, length)
        if d > 0:
            parts.append(mk("_W", "Params.washer_d / 2", c_outer, "Params.washer_t"))
            parts.append(mk("_H", "Params.bolt_head_d / 2", "(%s) + Params.washer_t" % c_outer, "Params.bolt_head_h"))
            parts.append(mk("_S", "1.5 mm", "(%s) + Params.washer_t - Params.bolt_len" % c_outer, "Params.bolt_len + Params.bolt_head_h"))
        else:
            parts.append(mk("_W", "Params.washer_d / 2", "(%s) - Params.washer_t" % c_outer, "Params.washer_t"))
            parts.append(mk("_H", "Params.bolt_head_d / 2", "(%s) - Params.washer_t - Params.bolt_head_h" % c_outer, "Params.bolt_head_h"))
            parts.append(mk("_S", "1.5 mm", "(%s) - Params.washer_t - Params.bolt_head_h" % c_outer, "Params.bolt_len + Params.bolt_head_h"))
    f = doc.addObject("Part::MultiFuse", name); f.Shapes = parts; f.Label = name + " (M3 볼트 4 + 와셔, 표시·간섭 확인용)"
    parent.addObject(f)
    return f


# ---- 기준 프레임 ----------------------------------------------------------
hull = doc.addObject("Part::Cylinder", "Hull_Ref"); hull.Label = "Hull_Ref (본체 참조, 축 X)"
hull.setExpression("Radius", "Params.hull_d / 2"); hull.setExpression("Height", "Params.hull_len")
hull.Placement = App.Placement(V(-150, 0, 0), App.Rotation(V(0, 1, 0), 90))
hull.setExpression(".Placement.Base.x", "-Params.hull_len / 2")
asm = doc.addObject("App::Part", "Arm_Assembly"); asm.Label = "Arm_Assembly"
base = part("Base_Frame", "Base_Frame (본체 고정: H1, 기저 고정판 S1)", parent=asm)
j1 = part("J1_Yaw", "J1_Yaw (J1 브래킷과 함께 요 회전)", {"x": "Params.mount_x"}, parent=asm)
j1.Placement.Rotation = App.Rotation(V(0, 0, 1), 0); j1.setExpression(".Placement.Rotation.Angle", "Params.j1_eff")
j2 = part("J2_Pitch", "J2_Pitch (L2 와 함께 피치)", {"x": "Params.j2_off_x", "z": "Params.zj2"}, parent=j1)
j2.Placement.Rotation = App.Rotation(V(0, 1, 0), 0); j2.setExpression(".Placement.Rotation.Angle", "Params.j2_eff")
j3 = part("J3_Pitch", "J3_Pitch (L3 와 함께 피치)", {"x": "Params.l2_len"}, parent=j2)
j3.Placement.Rotation = App.Rotation(V(0, 1, 0), 0); j3.setExpression(".Placement.Rotation.Angle", "Params.j3_eff")

# ---- 하우징 링크 (motor-case-v3) -------------------------------------------
HB, HL = mc.getObject("Housing_Body"), mc.getObject("Housing_Lid")


def housing(name, label, parent, rot, bx, by, bz):
    m = part(name + "_Mount", label, {"x": bx, "y": by, "z": bz}, rot=rot, parent=parent)
    for nm, src, lab in (("Body", HB, "본체"), ("Lid", HL, "뚜껑")):
        lk = doc.addObject("App::Link", name + "_" + nm); lk.LinkedObject = src; lk.Label = "[%s] %s (motor-case-v3 링크)" % (label.split()[0], lab)
        m.addObject(lk)
    return m


housing("H1", "H1 (J1 하우징, 원통 아래 받침대 주머니에 매달림)", base, App.Rotation(), "Params.mount_x - Params.mc_axis_x", "0 mm", "Params.zf1")
housing("H2", "H2 (J2 하우징)", j1, App.Rotation(V(1, 0, 0), 90), "Params.j2_off_x - Params.mc_axis_x", "Params.yf2", "Params.zj2")
housing("H3", "H3 (J3 하우징)", j2, App.Rotation(V(1, 0, 0), -90), "Params.l2_len - Params.mc_axis_x", "Params.yf3", "0 mm")
doc.recompute()

# ---- L0 : 받침대 (원통을 원형으로 감싸는 collar: 위는 반원, 아래는 평평한 사각 → 아래에 모터 주머니 + 고정판 S1) ----
XS1 = "Params.mount_x - Params.mc_axis_x"
RO = "(Params.hull_d / 2 + Params.cr_clr + Params.cr_wall_t)"
RI = "(Params.hull_d / 2 + Params.cr_clr)"
XC0 = "(Params.hull_len / 2 - Params.cr_len)"
ZB = "(Params.zf1 - Params.link_t)"
ZPT = "(-" + RI + " - Params.cr_t)"
c_ocyl = cyl(base, "L0_OuterCyl", "x", XC0, "0 mm", "0 mm", RO, "Params.cr_len")
c_obox = box(base, "L0_OuterBox", XC0, "-" + RO, ZB, "Params.cr_len", "2 * " + RO, "-" + ZB)
c_bore = cyl(base, "L0_HullBore", "x", XC0 + " - 1 mm", "0 mm", "0 mm", RI, "Params.cr_len + 2 mm")
c_pock = box(base, "L0_Pocket", XC0 + " - 1 mm", "-" + RI, "Params.zf1", "Params.cr_len + 2 mm", "2 * " + RI, ZPT + " - Params.zf1")
c0 = [c_bore, c_pock] + s_end_cuts(base, "L0", "z", ("Params.mount_x", "0 mm", "Params.zf1 - Params.link_t - 1 mm"), None, None,
                                   lambda hx, sg: (XS1 + " + Params." + hx, "(%d) * Params.mc_hole_y" % sg, "Params.zf1 - Params.link_t - 1 mm"))
solid(base, "L0_Cradle", "[L0] 받침대: 위는 반원으로 원통을 감싸고 아래는 평평한 사각, 아래 주머니에 H1 매달림 + 바닥 고정판 S1", [c_ocyl, c_obox], c0)
bolts(base, "Bolts_J1", "z", "Params.zf1 - Params.link_t", -1, lambda hx, sg: (XS1 + " + Params." + hx, "(%d) * Params.mc_hole_y" % sg))

# ---- J1 직각 브래킷 (J1 프레임): 회전판 끝(J1) + 가로 막대 + 세로 띠 + 고정판 끝(S2) ----
a_disc = cyl(j1, "B1_Disc", "z", "0 mm", "0 mm", "Params.z_r1", "Params.hub_r", "Params.link_t")
a_boss = cyl(j1, "B1_Boss", "z", "0 mm", "0 mm", "Params.z_r1 - Params.boss_h", "Params.boss_r", "Params.boss_h")
a_bar = box(j1, "B1_Bar", "0 mm", "-Params.link_w / 2", "Params.z_r1", "Params.j2_off_x", "Params.link_w", "Params.link_t")
a_strip = box(j1, "B1_Strip", "Params.j2_off_x - Params.link_w / 2", "Params.yf2", "Params.zj2 - Params.pl_hy", "Params.link_w", "Params.link_t", "Params.z_r1 + Params.link_t - (Params.zj2 - Params.pl_hy)")
a_s2 = box(j1, "B1_S2_Plate", "Params.j2_off_x - Params.mc_axis_x + Params.pl_x0", "Params.yf2", "Params.zj2 - Params.pl_hy", "Params.pl_x1 - Params.pl_x0", "Params.link_t", "2 * Params.pl_hy")
XS2 = "Params.j2_off_x - Params.mc_axis_x"
ZM = "(Params.z_r1 - Params.boss_h / 2)"
cb = [cyl(j1, "B1_PinHole", "z", "0 mm", "0 mm", "Params.z_r1 - Params.boss_h - 1 mm", "Params.pin_hole_d / 2", "Params.link_t + Params.boss_h + 2 mm"),
      cyl(j1, "B1_SetHole", "y", "0 mm", "0 mm", ZM, "Params.mc_m3_d / 2", "Params.boss_r + 1 mm"),
      hexp(j1, "B1_SetNut", "y", "0 mm", "Params.boss_r - Params.mc_nut_depth", ZM, "Params.mc_nut_depth + 1 mm"),
      box(j1, "B1_Slit", "-Params.boss_r - 1 mm", "-Params.slit_w / 2", "Params.z_r1 - Params.boss_h - 1 mm", "Params.boss_r + 1 mm", "Params.slit_w", "Params.boss_h + 1 mm"),
      cyl(j1, "B1_ClampHole", "y", "Params.cb_x", "-Params.cb_ext - 1 mm", ZM, "Params.mc_m3_d / 2", "2 * Params.cb_ext + 2 mm"),
      hexp(j1, "B1_ClampNut", "y", "Params.cb_x", "-Params.cb_ext - 1 mm", ZM, "Params.mc_nut_depth + 1 mm"),
      cyl(j1, "B1_ClampHead", "y", "Params.cb_x", "Params.cb_ext - Params.head_rec_depth", ZM, "Params.head_rec_d / 2", "Params.head_rec_depth + 1 mm")]
cb += s_end_cuts(j1, "B1", "y", ("Params.j2_off_x", "Params.yf2 - 1 mm", "Params.zj2"), None, None,
                 lambda hx, sg: (XS2 + " + Params." + hx, "Params.yf2 - 1 mm", "Params.zj2 + (%d) * Params.mc_hole_y" % sg))
solid(j1, "B1_Bracket", "[J1 직각 브래킷] 회전판 끝(J1) + 고정판 끝(S2)", [a_disc, a_boss, a_bar, a_strip, a_s2], cb)
bolts(j1, "Bolts_J2", "y", "Params.yf2 + Params.link_t", +1, lambda hx, sg: (XS2 + " + Params." + hx, "Params.zj2 + (%d) * Params.mc_hole_y" % sg))


# ---- 표준 링크 LINK(len): 로컬 프레임 = 회전판 끝 핀 축이 원점, 판 y 0~link_t, 보스 y link_t~link_t+boss_h, 막대 +X, 고정판 끝은 x=len ----
def std_link(frame, pre, label, len_expr):
    d = cyl(frame, pre + "_Disc", "y", "0 mm", "0 mm", "0 mm", "Params.hub_r", "Params.link_t")
    d.setExpression(".Placement.Base.y", "0 mm")
    bo = cyl(frame, pre + "_Boss", "y", "0 mm", "Params.link_t", "0 mm", "Params.boss_r", "Params.boss_h")
    bar = box(frame, pre + "_Bar", "0 mm", "0 mm", "-Params.link_w / 2", len_expr, "Params.link_t", "Params.link_w")
    sp = box(frame, pre + "_S_Plate", len_expr + " - Params.mc_axis_x + Params.pl_x0", "0 mm", "-Params.pl_hy", "Params.pl_x1 - Params.pl_x0", "Params.link_t", "2 * Params.pl_hy")
    YM = "(Params.link_t + Params.boss_h / 2)"
    cuts = [cyl(frame, pre + "_PinHole", "y", "0 mm", "-1 mm", "0 mm", "Params.pin_hole_d / 2", "Params.link_t + Params.boss_h + 2 mm"),
            cyl(frame, pre + "_SetHole", "z", "0 mm", YM, "0 mm", "Params.mc_m3_d / 2", "Params.boss_r + 1 mm"),
            hexp(frame, pre + "_SetNut", "z", "0 mm", YM, "Params.boss_r - Params.mc_nut_depth", "Params.mc_nut_depth + 1 mm"),
            box(frame, pre + "_Slit", "-Params.boss_r - 1 mm", "Params.link_t", "-Params.slit_w / 2", "Params.boss_r + 1 mm", "Params.boss_h + 1 mm", "Params.slit_w"),
            cyl(frame, pre + "_ClampHole", "z", "Params.cb_x", YM, "-Params.cb_ext - 1 mm", "Params.mc_m3_d / 2", "2 * Params.cb_ext + 2 mm"),
            hexp(frame, pre + "_ClampNut", "z", "Params.cb_x", YM, "-Params.cb_ext - 1 mm", "Params.mc_nut_depth + 1 mm"),
            cyl(frame, pre + "_ClampHead", "z", "Params.cb_x", YM, "Params.cb_ext - Params.head_rec_depth", "Params.head_rec_d / 2", "Params.head_rec_depth + 1 mm")]
    cuts += s_end_cuts(frame, pre, "y", (len_expr, "-1 mm", "0 mm"), None, None,
                       lambda hx, sg: (len_expr + " - Params.mc_axis_x + Params." + hx, "-1 mm", "(%d) * Params.mc_hole_y" % sg))
    return solid(frame, pre + "_Part", label, [d, bo, bar, sp], cuts)


# L2 (J2 프레임): 판 y = yf2 + rot_off ~ +link_t, 보스 바깥(+y)
f2 = part("L2_Frame", "L2_Frame (표준 링크 배치, 뒤집지 않음)", {"y": "Params.yf2 + Params.rot_off"}, parent=j2)
std_link(f2, "L2", "[L2] 표준 링크 (길이 = l2_len)", "Params.l2_len")
# L3 (J3 프레임): X 둘레 180° 뒤집어 판 y = yf3 − rot_off − link_t ~ yf3 − rot_off, 보스 바깥(−y)
f3 = part("L3_Frame", "L3_Frame (표준 링크 배치, X 둘레 180° 뒤집음)", {"y": "Params.yf3 - Params.rot_off"}, rot=App.Rotation(V(1, 0, 0), 180), parent=j3)
std_link(f3, "L3", "[L3] 표준 링크 (길이 = l3_len)", "Params.l3_len")

# S3 / S4 볼트 (L2 끝 = H3 허브, L3 끝 = 다음 관절 자리표시 → 볼트는 H3 쪽만)
bolts(j2, "Bolts_J3", "y", "Params.yf3 - Params.link_t", -1, lambda hx, sg: ("Params.l2_len - Params.mc_axis_x + Params." + hx, "(%d) * Params.mc_hole_y" % (-sg)))

# ---- 안쪽 정지 스페이서(링, 별도 출력): 회전판 안쪽면에 닿고 고정판과 0.5 mm 띄움 → 나사가 풀려도 링크가 볼트 머리 쪽으로 못 밀림 ----
def ring(parent, name, axis, x, y, z, label):
    o1 = cyl(parent, name + "_Out", axis, x, y, z, "Params.spacer_od / 2", "Params.spacer_h")
    sx, sy, sz = x, y, z
    if axis == "y":
        sy = "(" + y + ") - 1 mm"
    else:
        sz = "(" + z + ") - 1 mm"
    o2 = cyl(parent, name + "_In", axis, sx, sy, sz, "Params.pin_hole_d / 2", "Params.spacer_h + 2 mm")
    r = doc.addObject("Part::Cut", name); r.Base = o1; r.Tool = o2; r.Label = label
    parent.addObject(r)
    return r


ring(j1, "Spacer_J1", "z", "0 mm", "0 mm", "Params.z_r1 + Params.link_t", "[스페이서 J1] 링 Ø14 × 4.0, 별도 출력")
ring(j2, "Spacer_J2", "y", "0 mm", "Params.yf2 + Params.rot_off - Params.spacer_h", "0 mm", "[스페이서 J2] 링 Ø14 × 4.0, 별도 출력")
ring(j3, "Spacer_J3", "y", "0 mm", "Params.yf3 - Params.rot_off", "0 mm", "[스페이서 J3] 링 Ø14 × 4.0, 별도 출력")

# ---- 표시용 핀 (회전판에 고정: 하우징 앞면 2 mm 안쪽부터 pin_out 까지) ----
cyl(j1, "Pin_J1", "z", "0 mm", "0 mm", "Params.zf1 - Params.pin_out", "Params.pin_d / 2", "Params.pin_out + 2 mm")
cyl(j2, "Pin_J2", "y", "0 mm", "Params.yf2 - 2 mm", "0 mm", "Params.pin_d / 2", "Params.pin_out + 2 mm")
cyl(j3, "Pin_J3", "y", "0 mm", "Params.yf3 - Params.pin_out", "0 mm", "Params.pin_d / 2", "Params.pin_out + 2 mm")
tcp = doc.addObject("Part::Sphere", "Marker_TCP"); tcp.Radius = 3; tcp.Label = "Marker_TCP (L3 끝 고정판 축, 그리퍼 자리표시)"
tcp.setExpression(".Placement.Base.x", "Params.l3_len"); tcp.setExpression(".Placement.Base.y", "Params.yf3 - Params.rot_off - Params.link_t / 2")
j3.addObject(tcp)
doc.recompute()
bad = [(o.Name, o.getStatusString()) for o in doc.Objects if "Invalid" in o.State or "Error" in str(o.State)]
print("invalid:", bad)
for nm in ("L0_Cradle", "B1_Bracket", "L2_Part", "L3_Part"):
    s = doc.getObject(nm).Shape
    print(nm, "valid", s.isValid(), "solids", len(s.Solids), "vol %.0f" % s.Volume)
for a in ("chk_hub_vs_bar", "chk_body_vs_boss", "chk_boss_hub_x", "chk_l2_len", "pin_out", "rotor_gap", "zf1", "z_r1", "yf3"):
    print(a, sh.get(a))
doc.save()
print("SAVED", OUT)
