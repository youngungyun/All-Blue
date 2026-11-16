# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 — PRD-12 A4: 1:1 기어 연동 2지 그리퍼 개념 모델 (FreeCAD 1.1)

arm-concept.FCStd 에 한 번만 적용한다 (grip_cd alias 가 있으면 중단). 하우징 원본·L1~L3·J1~J3 관절 중심·FK 체인은 바꾸지 않는다.

구조 (모두 개념 형상, 파라미터는 전부 ASSUMED/CALC)
  J4 = 그리퍼 개폐 구동축 (손목 회전이 아님, FK/IK 에 포함하지 않음). H4(MG90S 하우징)의 출력축이 손가락 A 의 기어를 돌린다.
  손가락 A  : 서보 축(J4 축)에 클램프된 기어 + 손가락 (회전층 y = tcp_off_y).  개폐각 +grip_eff (J3 프레임에서 +y 축 회전)
  손가락 B  : 기어 B(같은 크기) + 손가락. J4 축에서 L3 방향에 수직으로 grip_cd 떨어진 곳의 고정 핀에서 돈다. 개폐각 -grip_eff (1:1 역회전)
  핀 지지   : L3 머리 바깥면에서 서 있는 기둥 + 핀 + 캡 (G_PostB). L3 머리는 변경하지 않는다. 기둥의 체결 방식은 미정(TBD).
  TCP       : 두 손가락 패드 사이의 파지 중심. TCP_Frame 에 평면 내 옵셋 tcp_off_z (= grip_cd/2) 만 추가한다.
기어 이빨은 모델링하지 않는다 (피치원보다 grip_gear_clr 작은 원판으로 대체, 상세 설계에서 인볼류트 이빨).
"""
import importlib.util
import os

import FreeCAD as App

HERE = r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts"
spec = importlib.util.spec_from_file_location("a3", os.path.join(HERE, "build-arm-a3.py"))
a3 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(a3)
S, R = a3.S, a3.R

ROWS = [
    S("A4 그리퍼 — 개폐 한계 (포즈 grip_deg 는 A1 에서 이미 있음: J4 = 개폐, FK/IK 미포함)"),
    R("grip_min", "=0 deg", "deg", "ASSUMED", "A4", "개폐각 최소"),
    R("grip_max", "=55 deg", "deg", "ASSUMED", "A4", "개폐각 최대 (최대 개구 약 80 mm 목표)"),
    R("grip_eff", "=max(grip_min; min(grip_max; grip_deg))", "deg", "CALC", "A4", "한계 안으로 자른 개폐각"),
    S("A4 그리퍼 — 기어·손가락 (전부 ASSUMED, 이빨 미모델링)"),
    R("grip_m", "=1 mm", "mm", "ASSUMED", "A4", "기어 모듈"),
    R("grip_zt", "=20", "", "ASSUMED", "A4", "기어 잇수 (A, B 같음)"),
    R("grip_pd", "=grip_m * grip_zt", "mm", "CALC", "A4", "기어 피치원 지름"),
    R("grip_cd", "=grip_pd", "mm", "CALC", "A4", "기어 중심 간 거리 = 피치원 지름 (1:1)"),
    R("grip_gear_clr", "=0.25 mm", "mm", "ASSUMED", "A4", "이빨 대신 쓰는 원판이 피치원보다 작은 양 (맞물림 자리표시)"),
    R("grip_gear_r", "=grip_pd / 2 - grip_gear_clr", "mm", "CALC", "A4", "기어 원판 반지름 (개념)"),
    R("grip_mid_z", "=grip_cd / 2", "mm", "CALC", "A4", "두 기어 중심의 중간 = 파지 중심선의 z (J4 축 기준, J3 프레임 평면 내)"),
    R("fin_w", "=8 mm", "mm", "ASSUMED", "A4", "손가락 막대 폭 (평면 내)"),
    R("fin_pad_t", "=2 mm", "mm", "ASSUMED", "A4", "손가락 끝 패드 두께 (평면 내)"),
    R("fin_pad_len", "=24 mm", "mm", "ASSUMED", "A4", "패드 길이"),
    R("fin_pad_h", "=12 mm", "mm", "ASSUMED", "A4", "패드 높이 (축 방향, 파지 접촉 깊이)"),
    R("grip_gap0", "=2 mm", "mm", "ASSUMED", "A4", "닫힘 자세에서 두 패드 사이 틈 (0 이면 맞닿음)"),
    R("fin_len", "=tcp_off + fin_pad_len / 2", "mm", "CALC", "A4", "손가락 길이 (J4 축 ~ 끝). 패드 중심 = tcp_off"),
    R("tcp_off_z", "=grip_mid_z", "mm", "CALC", "A4", "TCP(파지 중심)의 J4 프레임 z 옵셋 (평면 내, 한쪽으로 기어 B 가 있는 쪽 +)"),
    S("A4 그리퍼 — 핀 지지 (ASSUMED)"),
    R("post_d", "=5 mm", "mm", "ASSUMED", "A4", "기어 B 지지 기둥 지름"),
    R("post_gap", "=1 mm", "mm", "ASSUMED", "A4", "기둥 윗면 ~ 기어 B 틈, 핀 ~ 캡 틈"),
    R("pin_d", "=3 mm", "mm", "ASSUMED", "A4", "핀 지름"),
    R("pin_clr", "=0.2 mm", "mm", "ASSUMED", "A4", "핀 구멍 지름 여유"),
    R("cap_d", "=8 mm", "mm", "ASSUMED", "A4", "핀 끝 캡 지름"),
    R("cap_t", "=2 mm", "mm", "ASSUMED", "A4", "핀 끝 캡 두께"),
    S("A4 파지 대상 (임시, 실제 모형 치수 미확정 — 분석용)"),
    R("obj_urchin_d", "=70 mm", "mm", "TBD", "A4", "성게 모형 지름 (가시 제외 몸통, 임시)"),
    R("obj_star_t", "=20 mm", "mm", "TBD", "A4", "불가사리 모형 팔 두께 (임시)"),
    S("A4 검사 — 음수면 위반"),
    R("chk_grip_gears", "=grip_cd - 2 * grip_gear_r", "mm", "CALC", "", "기어 원판 사이 틈 (피치원 접촉 대신 자리표시)"),
    R("chk_fin_gear", "=(grip_cd - grip_gear_r) - (grip_mid_z - grip_gap0 / 2 - fin_pad_t)", "mm", "CALC", "",
      "닫힘 자세에서 손가락 A 막대 윗면 ~ 기어 B 원판 사이 틈"),
    R("chk_post_hole", "=(grip_cd - post_d / 2) - boss_hole_r - wall_min", "mm", "CALC", "", "기둥 바닥 ~ L3 보스 구멍 사이 벽 − 최소 벽"),
    R("chk_post_edge", "=head_hz - (grip_cd + post_d / 2) - wall_min", "mm", "CALC", "", "기둥 바닥 ~ L3 머리 가장자리 벽 − 최소 벽"),
    R("chk_grip_open", "=grip_max - 40 deg", "deg", "CALC", "", "(정보) 개폐각 최대가 40도보다 크면 손가락이 크게 뒤로 젖혀짐"),
]

FA_C, FB_C, POST_C = (0.90, 0.40, 0.30), (0.95, 0.65, 0.20), (0.55, 0.55, 0.60)


def main(save=True):
    doc = App.getDocument("arm_concept") if "arm_concept" in App.listDocuments() else App.openDocument(
        os.path.normpath(os.path.join(HERE, "..", "arm-concept.FCStd")))
    sh = doc.Params
    if sh.getCellFromAlias("grip_cd"):
        raise RuntimeError("이미 A4 가 적용된 파일입니다 (grip_cd alias 존재). 중단합니다.")
    last = max(int(c[1:]) for c in sh.getUsedCells() if c.startswith("A"))
    a3._write_rows(sh, ROWS, last + 1)
    r = sh.getCellFromAlias("grip_deg")[1:]
    sh.set("F" + r, "'J4 그리퍼 개폐각 (각 손가락, 0 = 닫힘, 손가락 A 는 +, B 는 −로 1:1 대칭 회전). 손목 회전이 아니며 FK/IK 에 포함하지 않음 (A4 에서 설명 갱신)")
    doc.recompute()

    B = a3.Builder(doc)
    tool = doc.getObject("Tool_Mount_J4Frame")

    def frame(name, label, base_z_expr, angle_expr):
        p = doc.addObject("App::Part", name)
        p.Label = label
        tool.addObject(p)
        p.Placement = App.Placement(App.Vector(), App.Rotation(App.Vector(0, 1, 0), 30))  # 0 도로 시작하면 축 정보가 사라지므로 30 도로 만든 뒤 식이 덮어씀
        if base_z_expr:
            p.setExpression(".Placement.Base.z", base_z_expr)
        p.setExpression(".Placement.Rotation.Angle", angle_expr)
        return p

    fa = frame("G_FingerA_Frame", "G 손가락 A (J4 축, +grip_eff)", None, "Params.grip_eff")
    fb = frame("G_FingerB_Frame", "G 손가락 B (기어 B 핀, -grip_eff)", "Params.grip_cd", "-Params.grip_eff")

    t2 = "link_t / 2"
    yy = ("tcp_off_y - " + t2, "tcp_off_y + " + t2)            # 회전층 판 두께 (y)
    yhub = ("tcp_off_y + " + t2, "tcp_off_y + " + t2 + " + hub_boss_h")  # 허브 (바깥 +y, j4_boss_sign = +1)
    ypad = ("tcp_off_y - fin_pad_h / 2", "tcp_off_y + fin_pad_h / 2")
    ext = "cut_ext"
    Z0 = "0 mm"

    # --- 손가락 A (프레임 원점 = J4 축, z 는 J4 축 기준)
    zA_in = "grip_mid_z - grip_gap0 / 2 - fin_pad_t"
    addA = [
        B.cyl_y(fa, "G_A_Gear", Z0, Z0, "grip_gear_r", yy),
        B.cyl_y(fa, "G_A_Hub", Z0, Z0, "hub_d / 2", yhub),
        B.box(fa, "G_A_Arm", (Z0, "fin_len"), yy, ("(%s) - fin_w" % zA_in, zA_in)),
        B.box(fa, "G_A_Pad", ("fin_len - fin_pad_len", "fin_len"), ypad, (zA_in, "grip_mid_z - grip_gap0 / 2")),
    ]
    baseA = B.fuse(fa, "G_A_Additive", addA)
    holeA = B.cyl_y(fa, "G_A_ShaftHole", Z0, Z0, "shaft_hole_r",
                    ("tcp_off_y - %s - %s" % (t2, ext), "tcp_off_y + %s + hub_boss_h + %s" % (t2, ext)))
    B.cut(fa, "G_FingerA_Part", "[개념] G 손가락 A (기어 + 서보 축 클램프 + 패드)", baseA, [holeA], FA_C)

    # --- 손가락 B (프레임 원점 = 기어 B 핀 축, 로컬 z = J4 축 기준 z - grip_cd)
    midB = "grip_mid_z - grip_cd"                                # 음수
    zB_in = "(%s) + grip_gap0 / 2 + fin_pad_t" % midB
    addB = [
        B.cyl_y(fb, "G_B_Gear", Z0, Z0, "grip_gear_r", yy),
        B.box(fb, "G_B_Arm", (Z0, "fin_len"), yy, (zB_in, "(%s) + fin_w" % zB_in)),
        B.box(fb, "G_B_Pad", ("fin_len - fin_pad_len", "fin_len"), ypad, ("(%s) + grip_gap0 / 2" % midB, zB_in)),
    ]
    baseB = B.fuse(fb, "G_B_Additive", addB)
    holeB = B.cyl_y(fb, "G_B_PinHole", Z0, Z0, "(pin_d + pin_clr) / 2", ("tcp_off_y - %s - %s" % (t2, ext), "tcp_off_y + %s + %s" % (t2, ext)))
    B.cut(fb, "G_FingerB_Part", "[개념] G 손가락 B (기어 B + 패드, 핀에서 회전)", baseB, [holeB], FB_C)

    # --- 기어 B 지지: L3 머리 바깥면(y = +link_t/2)에서 서는 기둥 + 핀 + 캡 (고정, J4 프레임 좌표)
    post = [
        B.cyl_y(tool, "G_Post", Z0, "grip_cd", "post_d / 2", (t2, "tcp_off_y - %s - post_gap" % t2)),
        B.cyl_y(tool, "G_Pin", Z0, "grip_cd", "pin_d / 2", ("tcp_off_y - %s - post_gap" % t2, "tcp_off_y + %s + post_gap" % t2)),
        B.cyl_y(tool, "G_Cap", Z0, "grip_cd", "cap_d / 2", ("tcp_off_y + %s + post_gap" % t2, "tcp_off_y + %s + post_gap + cap_t" % t2)),
    ]
    pf = B.fuse(tool, "G_PostB_Part", post)
    pf.Label = "[개념] G 기어 B 지지 (기둥 + 핀 + 캡, L3 머리에 고정 — 체결 TBD)"
    if App.GuiUp:
        pf.ViewObject.ShapeColor = POST_C

    # --- TCP: 파지 중심 (평면 내 z 옵셋 추가)
    tcp = doc.getObject("TCP_Frame")
    tcp.setExpression(".Placement.Base.z", "Params.tcp_off_z")
    doc.recompute()
    if save:
        doc.save()
    return doc


if __name__ == "__main__":
    main()
