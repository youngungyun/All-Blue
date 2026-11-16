# -*- coding: utf-8 -*-
"""
All Blue 3DOF 로봇팔 v8 — (v7 기반) 링크 L2/L3 를 굽은 링크 하나로 합침(bend_deg: +60 = 변형 A 갈고리가 아래로, -60 = 변형 B 위로), 모터 3개(J1 회전, J2 팔 들기, H3 는 그리퍼 개폐를 평행사변형 막대로 전달), H2/H3 케이스 간격 +20 mm (components/arm/version 8/arm-mg996r-v8.FCStd). v7 설명: v6 + 3지 갈고리 그리퍼(J4, 오렌지 껍질형): L3 끝 고정판에 MG996R 케이스 H4, 서보 크랭크 -> 막대 -> 슬라이더 -> 링크 3개 -> 손가락 3개(120도), 안쪽으로 휜 얇은 끝, 실리콘 패드 홈. v5 복사 + 잠수정 지름 Ø60 -> Ø120 (사용자 확정 2026-10-28, 길이 300). J3 모터(H3)를 J1 브래킷에 고정해 J2 와 같은 축 위에 마주 보게 놓고, 평행사변형(크랭크 + 막대)으로 L3 를 구동한다. 링크 끝에는 무거운 케이스가 없다. v5 파일은 수정하지 않음 (FreeCADCmd, 새 파일 한 번만: components/arm/version 7/arm-mg996r-v7.FCStd)

목적: arm-mockup / arm-motorcase-adj 를 장기적으로 대체. MG90S 파일은 전혀 참조하지 않는다.
  1) 관절 회전 확인: 회전판·볼트 머리·허브가 전 회전 범위에서 서로 걸리지 않도록 층 간격(rotor_gap)을 둔다.
  2) 실제 부착: 하우징 허브(M3 볼트 4 + 너트 홈)에 고정판을 볼트(머리+와셔는 판 바깥쪽)로 체결. 볼트·와셔 모델 포함.
  3) 링크 재사용: 표준 링크 LINK(len) = [회전판 끝 | 막대 | 고정판 끝] 한 종류, 길이 len 만 다름. L2, L3 는 같은 형상(L3 는 X 둘레 180° 뒤집어 사용).
     J1 직각 브래킷, 기저 고정판 S1 은 같은 인터페이스(회전판 끝, 고정판 끝)를 쓴다.
  하우징 = motor-case-v3.FCStd 의 Housing_Body / Housing_Lid 를 App::Link (복제 아님). 허브 값은 `motor_case_v3#Parameters.*` 를 mc_* alias 로 읽는다.

하우징 프레임: Z_h = 출력축 방향(앞면 Z_h=0, 핀은 −Z_h 로 나감, 모터·뒷면은 +Z_h), X_h = 폭(축 X_h = mc_axis_x), Y_h = 높이(허브 볼트 열 ±mc_hole_y).
층(월드 Y, J2/J3 프레임): H2 앞면 y=0 | S2 y 0~4 | 간격 4.5 | R2/L2 판 y 8.5~12.5 (= S3 와 같은 층), 회전판 보스는 바깥쪽(y 12.5~20.5) | H3 앞면 y=12.5 (몸통 y>12.5) | R3/L3 판 y 0~4, 보스 y −8~0.
"""
import math
import os
import sys

import FreeCAD as App
import Part

V = App.Vector
sys.path.insert(0, r"C:\geonhee\AllBlue\cad\components\3dof-manipulator\assembly\scripts")
import claw_geom as C
OUT = r"C:\geonhee\AllBlue\cad\components\arm\version 8\arm-mg996r-v8.FCStd"
MC = r"C:\geonhee\AllBlue\cad\components\motor-case\version 5\motor-case-v5.FCStd"
if os.path.exists(OUT):
    raise RuntimeError("이미 파일이 있습니다. 덮어쓰지 않습니다: " + OUT)

mc = App.openDocument(MC)
mc.recompute()
doc = App.newDocument("arm_mg996r_v8")
doc.saveAs(OUT)          # 외부 문서 링크는 문서가 먼저 저장돼 있어야 만들 수 있다
sh = doc.addObject("Spreadsheet::Sheet", "Params"); sh.Label = "Params"
for c, t in zip("ABCDEF", ("이름", "값", "단위", "상태", "출처", "설명")):
    sh.set(c + "1", "'" + t); sh.setStyle(c + "1", "bold")
COL = {"POSE": (0.85, 0.80, 1.0), "GIVEN": (0.80, 0.88, 1.0), "CALC": (0.88, 0.88, 0.88), "ASSUMED": (1.0, 0.95, 0.65), "TBD": (1.0, 0.78, 0.78), "LINK": (0.75, 0.95, 0.95), "MEASURED": (0.78, 0.95, 0.78)}
MCP = "motor_case_v5#Parameters."
ROWS = [
    ("--- 관절각 (여기 값만 바꿈) ---",),
    ("j1_deg", "=0 deg", "deg", "POSE", "사용자", "J1 요 (수직축)"),
    ("j2_deg", "=45 deg", "deg", "POSE", "사용자", "J2 어깨 피치 (0 = 링크가 +X 수평, + = 아래로)"),
    ("bend_deg", "=-60 deg", "deg", "POSE", "사용자", "링크 굽힘 각도: +60 = 변형 A (갈고리 쪽이 첫 구간보다 60도 아래로), -60 = 변형 B (위로). 값만 바꾸면 모양이 바뀜"),
    ("j4_deg", "=0 deg", "deg", "POSE", "사용자", "J4 갈고리 벌어짐 = 손가락 회전각 (0 = 닫힘, + = 벌어짐). 서보 각도는 g3 링크 기구로 따로 계산됨"),
    ("--- 관절 범위 (PRD-00, ASSUMED) ---",),
    ("j1_min", "=-90 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""), ("j1_max", "=90 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""),
    ("j2_min", "=0 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""), ("j2_max", "=90 deg", "deg", "ASSUMED", "PRD-00 §3.2", ""),
    ("j4_min", "=0 deg", "deg", "ASSUMED", "닫힘", ""), ("j4_max", "=50 deg", "deg", "ASSUMED", "링크 기구가 거의 일직선이 되기 전 (손가락 사이 지름 약 70 mm)", ""),
    ("j1_eff", "=min(max(j1_deg; j1_min); j1_max)", "deg", "CALC", "계산", "범위 안으로 자른 값"),
    ("j2_eff", "=min(max(j2_deg; j2_min); j2_max)", "deg", "CALC", "계산", ""),
    ("j4_eff", "=min(max(j4_deg; j4_min); j4_max)", "deg", "CALC", "계산", "범위 안으로 자른 값"),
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
    ("rot_off", "=link_t + rotor_gap", "mm", "CALC", "계산", "하우징 앞면 ~ 회전판 안쪽면 (J1 과 그리퍼 크랭크용)"),
    ("pin_real_out", "=30.5 mm", "mm", "MEASURED", "사용자 보유 샤프트 최소 50 mm - 케이스 안쪽 19.5 mm (motor-assembly-mockup-v5 보고서: 핀 안쪽 끝이 앞면에서 19.5 안)", "샤프트가 하우징 앞면 밖으로 나오는 길이"),
    ("rot_off1", "=pin_real_out - link_t - boss_h - 2 mm", "mm", "CALC", "J1: 샤프트 50 mm 기준 핀 끝이 보스 끝보다 2 mm 더 나오게", "H1 앞면 ~ J1 회전판 안쪽면"),
    ("spacer1_h", "=rot_off1 - link_t - 0.5 mm", "mm", "CALC", "계산", "J1 스페이서 링 높이 (J2/J3 와 같은 12 mm)"),
    ("rotor_gap2", "=pin_real_out - 2 * link_t - boss_h - 2 mm", "mm", "CALC", "v8: 핀 끝이 보스 끝보다 2 mm 더 나오게 (샤프트 50 mm 기준)", "H2/H3 고정판 바깥면 ~ 회전판 안쪽면 간격"),
    ("rot_off2", "=link_t + rotor_gap2", "mm", "CALC", "계산", "H2/H3 하우징 앞면 ~ 회전판 안쪽면"),
    ("spacer2_h", "=rotor_gap2 - 0.5 mm", "mm", "CALC", "계산", "H2/H3 쪽 스페이서 링 높이 (긴 링)"),
    ("pin_out2", "=rot_off2 + link_t + boss_h + 2 mm", "mm", "CALC", "회전판 + 보스 + 여유 2", "H2/H3 핀이 하우징 앞면에서 나오는 길이 (양쪽 핀 끝 사이 4 mm 틈이 남음)"),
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
    ("l2_len", "=70 mm", "mm", "ASSUMED", "v7 컴팩트 값 유지", "링크 첫 구간 길이 (J2 축 A ~ 굽은 곳 Pb). 평행사변형 막대 길이와 같음"),
    ("l3_len", "=0 mm", "mm", "ASSUMED", "v8: 굽은 곳 핀 Pb 가 둘째 구간 프레임의 원점 (갈고리 크랭크 축)", "둘째 구간 프레임에서 크랭크 축의 x (0)"),
    ("g8_y0", "=-6.5 mm", "mm", "ASSUMED", "막대 층(-2 ~ +2) 바로 아래 맞춤: 둘째 구간 판이 y -10.5 ~ -6.5 이고 갈고리 쪽이 +y", "둘째 구간 판 윗면 y (프레임을 X 둘레 180도 뒤집어 놓음)"),
    ("psi_max", "=180 deg", "deg", "ASSUMED", "MG996R 회전 범위 180도", "J3 서보(크랭크) 절대각 상한 (= j2 + j3)"),
    ("crank_len", "=20 mm", "mm", "ASSUMED", "v7 컴팩트: 서보 토크 약 1.1 N*m / 0.02 m = 막대 힘 약 54 N (v6 은 30 mm)", "크랭크 길이 (= L3 의 막대 연결점 ~ J3 축 거리, 평행사변형이라 같아야 함)"),
    ("rod_w", "=10 mm", "mm", "ASSUMED", "임시", "막대(J3 구동) 폭"),
    ("rod_y0", "=-link_t / 2", "mm", "ASSUMED", "H2/H3 핀 끝 사이 가운데", "평행사변형 막대 층 아랫면 y (두께 link_t, -2 ~ +2)"),
    ("l3_y0", "=yf2 + rot_off + link_t + spacer_h", "mm", "CALC", "L2 판 윗면 + 스페이서 링 높이", "L3 판 아랫면 y (J3 축 B 위, L2 판 위에 링을 끼워 올림)"),
    ("--- 그리퍼 J4: 3지 갈고리 (손가락 모양은 claw_geom.py 정적 모양, 아래 g3_* 는 기구 계산에 쓰는 값) ---",),
    ("g3_yc", "=-10.5 mm", "mm", "ASSUMED", "서보 크랭크 층(y -16.5~-12.5)과 막대 층(y -12.5~-8.5)의 경계 아래 가운데", "갈고리 축의 y (L3 프레임), 축은 +x 방향, z = 0"),
    ("g3_Hr", "=24 mm", "mm", "ASSUMED", "탐색: 성게 지름 40 기준 (닫힘 안쪽 반지름 16, 20도에서 반지름 27, 입구 24)", "손가락 힌지 반지름 (축에서)"),
    ("g3_qx", "=0 mm", "mm", "CALC", "claw_geom.tine 이 계산해 채움", "링크 연결점 Q 의 힌지 기준 X (닫힘 자세)"),
    ("g3_qr", "=0 mm", "mm", "CALC", "claw_geom.tine 이 계산해 채움", "링크 연결점 Q 의 힌지 기준 r (닫힘 자세, 음수 = 축 쪽)"),
    ("g3_Ll", "=32 mm", "mm", "ASSUMED", "탐색 결과 (스트로크 약 21 mm)", "링크 길이 (슬라이더 귀 ~ 손가락 레버 Q)"),
    ("g3_rs", "=14 mm", "mm", "ASSUMED", "이웃 링크 판끼리 안 닿게", "슬라이더 귀의 링크 핀 반지름"),
    ("g3_e", "=18 mm", "mm", "ASSUMED", "탐색: 링크를 바깥으로 뺀 구조 (스트로크 약 19 mm)", "손가락 레버 길이 (힌지 뒤쪽, 기록용 — 모양은 claw_geom.tine_lever)"),
    ("g3_a0", "=120 deg", "deg", "ASSUMED", "탐색", "손가락 레버 방향 (닫힘 자세, +X 에서 반시계, 기록용)"),
    ("g3_Ls", "=15 mm", "mm", "ASSUMED", "임시", "슬라이더 뒤 핀 R 에서 귀 핀 S 까지 거리"),
    ("g3_c", "=20 mm", "mm", "ASSUMED", "크랭크 핀이 서보 보스(반경 12) 밖에 오도록, 토크 1.1 N*m / 20 mm = 막대 힘 약 54 N", "서보 크랭크 길이"),
    ("g3_Lr", "=34 mm", "mm", "ASSUMED", "크랭크 20, 막대 34 이면 서보 약 57도로 스트로크 약 19 mm", "크랭크 막대 길이 (K ~ 슬라이더 뒤 핀 R)"),
    ("g3_xH", "=0 mm", "mm", "CALC", "빌더가 계산해 채움 (닫힘 자세에서 크랭크가 15도가 되게)", "손가락 힌지 X (L3 프레임)"),
    ("--- 배치 (ASSUMED) ---",),
    ("hull_d", "=120 mm", "mm", "GIVEN", "사용자: 잠수정 원통 지름 12 cm (2026-10-28, v5 까지는 6 cm 로 설계)", "잠수정 원통 외경"),
    ("hull_len", "=300 mm", "mm", "GIVEN", "사용자: 잠수정 길이 30 cm (2026-10-28)", "잠수정 원통 길이 (X 방향, 중심 x=0)"),
    ("cr_clr", "=0.3 mm", "mm", "ASSUMED", "FDM 여유", "받침대 구멍 ~ 원통 한쪽 틈"),
    ("cr_wall_t", "=4 mm", "mm", "ASSUMED", "임시", "받침대 옆벽·반원 부분 두께"),
    ("cr_t", "=4 mm", "mm", "ASSUMED", "임시", "원통 밑 바닥 판 두께 (원통과 모터 주머니 사이)"),
    ("cr_len", "=70 mm", "mm", "ASSUMED", "임시 (하우징 폭 56.5 보다 길게)", "받침대가 원통을 감싸는 길이 (X 방향, 원통 꼬리 끝에 맞춤)"),
    ("housing_gap", "=3 mm", "mm", "ASSUMED", "임시", "모터 뚜껑 윗면 ~ 바닥 판 아랫면 (뚜껑 열 여유)"),
    ("mount_x", "=hull_len / 2 - cr_len / 2 + mc_axis_x", "mm", "CALC", "계산", "J1 축 X 위치 (하우징 중심이 받침대 길이 중앙 아래)"),
    ("zf1", "=-hull_d / 2 - cr_clr - cr_t - housing_gap - (mc_depth + mc_lid_t)", "mm", "CALC", "계산", "H1 앞면(허브 면) z. 모터 몸통은 이 면 위(+z)로 받침대 주머니 안에 매달리고, 핀은 아래로 나감"),
    ("z_r1", "=zf1 - rot_off1 - link_t", "mm", "CALC", "계산", "J1 회전판 아랫면 z"),
    ("j2_off_x", "=0 mm", "mm", "ASSUMED", "v6: J1 축 바로 아래에 J2/J3 케이스를 둠 (v5 는 40 mm). J1 이 돌아도 무거운 케이스 두 개가 원을 그리지 않게", "J1 축 ~ J2 축 X 거리 (J1 브래킷 가로 막대 길이)"),
    ("zj2", "=z_r1 - pl_hy - 11 mm", "mm", "CALC", "v8: J1 핀 끝(보스 끝 + 2 mm)이 아래 크랭크 끝 원판 반지름(20 + 7 = 27 mm)보다 위에 오도록 J2 축을 6 mm 더 내림 (이전 5 mm)", "J2 축 z (J1 프레임). 하우징 깊이가 바뀌면 자동 갱신"),
    ("yf2", "=-36 mm", "mm", "ASSUMED", "v8: 사용자 요청 (모터 축 사이 +20 mm: 52 -> 72). 양쪽 대칭 유지 (yf3 = -yf2)", "H2 앞면 y"),
    ("yf3", "=-yf2", "mm", "CALC", "대칭", "H3 앞면 y"),
    ("--- 검사 (음수면 위반) ---",),
    ("chk_hub_vs_bar", "=z_r1 - (zj2 + pl_hy)", "mm", "CALC", "계산", "H2 허브 윗면 ~ J1 브래킷 가로 막대 아랫면 (> 0)"),
    ("chk_body_vs_boss", "=(z_r1 - boss_h) - (zj2 + mc_h / 2)", "mm", "CALC", "계산", "H2 몸통 윗면 ~ J1 보스 아랫면 (> 0)"),
    ("chk_boss_hub_x", "=(-yf2 - link_t) - boss_r", "mm", "CALC", "계산", "H2 판(y = yf2 ~ yf2 + 4)과 J1 보스(반경 boss_r)의 y 방향 간격 (> 0)  [v6 에서 정의 변경]"),
    ("chk_pin_tips", "=(yf3 - pin_out2) - (yf2 + pin_out2) - link_t", "mm", "CALC", "계산", "H2 핀 끝 ~ H3 핀 끝 사이에서 막대 층(두께 link_t)을 뺀 여유 (> 0, 막대와 양쪽 핀 끝 틈의 합)"),
    ("chk_rod_clear_h2", "=rod_y0 - (yf2 + pin_out2)", "mm", "CALC", "계산", "막대 아랫면 ~ H2 핀 끝 (> 0)"),
    ("chk_rod_clear_h3", "=(yf3 - pin_out2) - (rod_y0 + link_t)", "mm", "CALC", "계산", "막대 윗면 ~ H3 핀 끝 (> 0)"),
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
housing("H3", "H3 (J3 하우징, 뒤집음: 폭 방향 쏠림이 H2 와 반대)", j1, App.Rotation(V(0, 1, 0), 180).multiply(App.Rotation(V(1, 0, 0), -90)), "Params.j2_off_x + Params.mc_axis_x", "Params.yf3", "Params.zj2")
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
a_bar = box(j1, "B1_Bar", "0 mm", "-Params.link_w / 2", "Params.z_r1", "max(Params.j2_off_x; 1 mm)", "Params.link_w", "Params.link_t")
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
a_ybar = box(j1, "B1_YBar", "Params.j2_off_x - Params.link_w / 2", "Params.yf2", "Params.z_r1", "Params.link_w", "Params.yf3 - Params.yf2", "Params.link_t")
a_strip3 = box(j1, "B1_Strip3", "Params.j2_off_x - Params.link_w / 2", "Params.yf3 - Params.link_t", "Params.zj2 - Params.pl_hy", "Params.link_w", "Params.link_t", "Params.z_r1 + Params.link_t - (Params.zj2 - Params.pl_hy)")
a_s3 = box(j1, "B1_S3_Plate", "Params.j2_off_x + Params.mc_axis_x - Params.pl_x1", "Params.yf3 - Params.link_t", "Params.zj2 - Params.pl_hy", "Params.pl_x1 - Params.pl_x0", "Params.link_t", "2 * Params.pl_hy")
cb += s_end_cuts(j1, "B1b", "y", ("Params.j2_off_x", "Params.yf3 - Params.link_t - 1 mm", "Params.zj2"), None, None,
                 lambda hx, sg: ("Params.j2_off_x + Params.mc_axis_x - Params." + hx, "Params.yf3 - Params.link_t - 1 mm", "Params.zj2 + (%d) * Params.mc_hole_y" % sg))
solid(j1, "B1_Bracket", "[J1 직각 브래킷] 회전판 끝(J1) + 가로 막대 + 고정판 2장(S2: H2, S3: H3)", [a_disc, a_boss, a_bar, a_strip, a_s2, a_ybar, a_strip3, a_s3], cb)
bolts(j1, "Bolts_J2", "y", "Params.yf2 + Params.link_t", +1, lambda hx, sg: (XS2 + " + Params." + hx, "Params.zj2 + (%d) * Params.mc_hole_y" % sg))
bolts(j1, "Bolts_H3", "y", "Params.yf3 - Params.link_t", -1, lambda hx, sg: ("Params.j2_off_x + Params.mc_axis_x - Params." + hx, "Params.zj2 + (%d) * Params.mc_hole_y" % (-sg)))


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


# ---- v6 링크: 회전판 끝(disc + boss + 핀 구멍 + 고정나사 + 슬릿 + 클램프). x0 = 핀 축 x, side = +1: 보스가 +y (y link_t ~ link_t + boss_h), -1: 보스가 -y ----
def rotor_end(frame, pre, x0, side):
    X = lambda dx: "(%s) + (%s)" % (x0, dx)
    if side > 0:
        ybs, ym, slit_y, pin_y = "Params.link_t", "(Params.link_t + Params.boss_h / 2)", "Params.link_t", "-1 mm"
    else:
        ybs, ym, slit_y, pin_y = "-Params.boss_h", "(-Params.boss_h / 2)", "-Params.boss_h - 1 mm", "-Params.boss_h - 1 mm"
    d = cyl(frame, pre + "_Disc", "y", x0, "0 mm", "0 mm", "Params.hub_r", "Params.link_t")
    bo = cyl(frame, pre + "_Boss", "y", x0, ybs, "0 mm", "Params.boss_r", "Params.boss_h")
    cuts = [cyl(frame, pre + "_PinHole", "y", x0, pin_y, "0 mm", "Params.pin_hole_d / 2", "Params.link_t + Params.boss_h + 2 mm"),
            cyl(frame, pre + "_SetHole", "z", x0, ym, "0 mm", "Params.mc_m3_d / 2", "Params.boss_r + 1 mm"),
            hexp(frame, pre + "_SetNut", "z", x0, ym, "Params.boss_r - Params.mc_nut_depth", "Params.mc_nut_depth + 1 mm"),
            box(frame, pre + "_Slit", X("-Params.boss_r - 1 mm"), slit_y, "-Params.slit_w / 2", "Params.boss_r + 1 mm", "Params.boss_h + 1 mm", "Params.slit_w"),
            cyl(frame, pre + "_ClampHole", "z", X("Params.cb_x"), ym, "-Params.cb_ext - 1 mm", "Params.mc_m3_d / 2", "2 * Params.cb_ext + 2 mm"),
            hexp(frame, pre + "_ClampNut", "z", X("Params.cb_x"), ym, "-Params.cb_ext - 1 mm", "Params.mc_nut_depth + 1 mm"),
            cyl(frame, pre + "_ClampHead", "z", X("Params.cb_x"), ym, "Params.cb_ext - Params.head_rec_depth", "Params.head_rec_d / 2", "Params.head_rec_depth + 1 mm")]
    return [d, bo], cuts


# ---- v8 링크 (J2 프레임, 한 부품으로 출력): 첫 구간 판 y = yf2 + rot_off2 ~ +link_t (A 끝은 J2 핀에 클램프, 보스 +y) + 막대 + 굽은 곳 연결판
f2 = part("LSeg1_Frame", "LSeg1_Frame (링크 첫 구간)", {"y": "Params.yf2 + Params.rot_off2"}, parent=j2)
a1, c1 = rotor_end(f2, "LA", "0 mm", +1)
bar1 = box(f2, "LS1_Bar", "0 mm", "0 mm", "-Params.link_w / 2", "Params.l2_len", "Params.link_t", "Params.link_w")
web = box(f2, "LS1_Web", "Params.l2_len - 10 mm", "0 mm", "-12 mm", "20 mm", "Params.g8_y0 - (Params.yf2 + Params.rot_off2)", "24 mm")
c1 = c1 + [cyl(f2, "LS1_PinThru", "y", "Params.l2_len", "-1 mm", "0 mm", "Params.pin_hole_d / 2", "Params.g8_y0 - (Params.yf2 + Params.rot_off2) + 2 mm")]
solid(f2, "L_Seg1", "[링크 첫 구간] A 끝 J2 핀 클램프 + 막대 + 굽은 곳 연결판 (둘째 구간과 한 부품)", a1 + [bar1, web], c1)
# 둘째 구간: 굽은 곳 Pb 에서 bend_deg 만큼 꺾임, 프레임은 X 둘레 180도 뒤집어 판이 y g8_y0 - link_t ~ g8_y0, 갈고리 쪽이 +y
f2p = part("Seg2_Pivot", "Seg2_Pivot (굽은 곳 Pb: 링크 둘째 구간이 bend_deg 만큼 꺾임)", {"x": "Params.l2_len"}, parent=j2)
f2p.Placement.Rotation = App.Rotation(V(0, 1, 0), 0); f2p.setExpression(".Placement.Rotation.Angle", "Params.bend_deg")
f3 = part("Seg2_Frame", "Seg2_Frame (둘째 구간 프레임: 뒤집음, 갈고리 쪽 +y)", {"y": "Params.g8_y0"}, rot=App.Rotation(V(1, 0, 0), 180), parent=f2p)
d3, c3 = rotor_end(f3, "LB", "0 mm", +1)
keep_ = [c for c in c3 if "PinHole" in c.Name]
drop_ = [c.Name for c in c3 if "PinHole" not in c.Name]
for n_ in drop_:
    doc.removeObject(n_)
c3 = keep_                    # 굽은 곳 핀 Pb 를 클램프하는 보스 (판 -y 쪽)
# ---- 3지 갈고리(링크를 바깥으로 뺀 구조) 상수와 정적 모양 ----
HR_, RT_, LT_ = 24.0, 110.0, 55.0
D0_ = -5.0                                                  # 손가락 미리 돌림(도): 닫힘 끝 반지름 약 6
TB_, ROOTR_ = 8.0, 6.0
E_, A0_ = 18.0, 120.0                                       # 레버 길이, 방향(도)
PAD_D_, PAD_T_, HOLE_ = 1.5, 5.0, 3.4
LL_, RS_, CR_, LR_, LS_ = 32.0, 14.0, 20.0, 34.0, 15.0
PHIM_ = 50.0
YC_ = -10.5
PSI_ = (180.0, 300.0, 60.0)
BASE_R_, BASE_X0_, BASE_X1_ = 19.0, -20.0, -14.0            # 갈고리 뒷벽 원판 (힌지 기준 X)
EAR_WRAP_ = 1.5                                             # 귀 판이 원판 앞면 밖으로 더 나오는 길이 (보강)
ARC_R0_, ARC_R1_, ARC_A0_, ARC_A1_ = 14.25, 24.0, 125.0, 200.0   # 귀 판 호 모양 홈: 힌지 중심 반지름 범위, 각도 범위(도, +x 에서 반지름 방향으로)
sh_ = doc.Params
tine_sh, (QX_, QY_) = C.tine_lever(RT_, LT_, 10.0, 4.0, TB_, ROOTR_, E_, A0_, 8.0, 5.0, PAD_D_, PAD_T_, HOLE_, D0_)
S_ = C.solve_stroke(HR_, QX_, QY_, LL_, RS_, [0.0, PHIM_])
OX_ = sh_.get("l3_len").Value
th_c = math.radians(15.0)
R_closed_ = OX_ + CR_ * math.cos(th_c) + math.sqrt(LR_ ** 2 - (CR_ * math.sin(th_c)) ** 2)
XH_ = R_closed_ - S_[0] + LS_
sh_.set(sh_.getCellFromAlias("g3_qx"), "=%.4f mm" % QX_)
sh_.set(sh_.getCellFromAlias("g3_qr"), "=%.4f mm" % QY_)
sh_.set(sh_.getCellFromAlias("g3_xH"), "=l3_len + %.4f mm" % (XH_ - OX_))
doc.recompute()
base_sh = Part.makeCylinder(BASE_R_, BASE_X1_ - BASE_X0_, V(XH_ + BASE_X0_, YC_, 0), V(1, 0, 0))
for psi in PSI_:
    pl = App.Placement(V(XH_, YC_, 0), App.Rotation(V(1, 0, 0), psi))
    ears = C.ear_pair(HR_, BASE_X0_ - 2, BASE_X1_ + EAR_WRAP_, 6.0, 14.0, HR_ + 5.0, 10.0, 13.0, HOLE_)   # 귀 판이 원판 앞면 밖으로 EAR_WRAP_ 만큼 더 나와 감쌈 (뒷면 쪽은 2 mm 나와 있음)
    base_sh = base_sh.fuse(ears.transformed(pl.toMatrix()))
# 귀 판 뒤쪽 바깥 모서리 깎기 (손가락을 많이 벌릴 때 링크 판 볼트 머리가 스치는 자리). 손가락 로컬 x -23 ~ -13, 반지름 24 ~ 30
for psi in PSI_:
    pl = App.Placement(V(XH_, YC_, 0), App.Rotation(V(1, 0, 0), psi))
    # 호 모양 홈: 손가락 힌지(x 0, 반지름 HR_) 를 중심으로 반지름 ARC_R0_ ~ ARC_R1_, 각도 ARC_A0_ ~ ARC_A1_ (링크 판 볼트 머리가 그리는 호를 따라)
    ring_ = Part.makeCylinder(ARC_R1_, 40.0, V(0, HR_, -20.0), V(0, 0, 1)).cut(Part.makeCylinder(ARC_R0_, 40.0, V(0, HR_, -20.0), V(0, 0, 1)))
    wedge_pts = [V(0, HR_, -20.0)] + [V(2 * ARC_R1_ * math.cos(math.radians(a)), HR_ + 2 * ARC_R1_ * math.sin(math.radians(a)), -20.0) for a in range(int(ARC_A0_), int(ARC_A1_) + 1, 5)]
    wedge_ = Part.Face(Part.makePolygon(wedge_pts + [wedge_pts[0]])).extrude(V(0, 0, 40.0))
    notch = ring_.common(wedge_).transformed(pl.toMatrix())
    base_sh = base_sh.cut(notch)
base_sh = base_sh.removeSplitter()
gext1 = box(f3, "L3_GExt1", "Params.l3_len + 4 mm", "0 mm", "-14 mm", "24 mm", "Params.link_t", "28 mm")
gext2 = box(f3, "L3_GExt2", "Params.l3_len + 26 mm", "2 mm", "-6 mm", "Params.g3_xH - 18 mm - (Params.l3_len + 26 mm)", "12 mm", "12 mm")
basef = doc.addObject("Part::Feature", "L3_ClawBase"); basef.Shape = base_sh; basef.Label = "L3_ClawBase (갈고리 뒷벽 원판 + 손가락 힌지 귀 6개, 정적 모양)"
f3.addObject(basef)
# 슬라이더 쪽 링크 판 볼트(S) 가 손가락 0~PHIM_ 사이에 그리는 궤적 + 여유 1 mm 만큼 연장 팔 등을 파낸다 (머리 Ø5, 너트 모서리 Ø6 실측 → 반지름 3.0 + 1.0). 머리/너트 방향은 어느 쪽이든 되도록 양쪽(±z) 모두.
S_REL_R_ = 4.0
SX_ = C.solve_stroke(HR_, QX_, QY_, LL_, RS_, [a * 1.0 for a in range(0, int(PHIM_) + 1, 5)])
cyls_ = []
for psi in PSI_:
    pl = App.Placement(V(XH_, YC_, 0), App.Rotation(V(1, 0, 0), psi))
    for X_ in SX_:
        for z0_ in (7.5, -11.5):
            cyls_.append(Part.makeCylinder(S_REL_R_, 4.0, V(X_, RS_, z0_), V(0, 0, 1)).transformed(pl.toMatrix()))   # 머리 높이 3 + 여유 1
rel_ = cyls_[0].multiFuse(cyls_[1:])
# 원기둥을 겹친 홈은 바닥이 비스듬하고 울퉁불퉁하다 → 연장 팔(GExt2: x 26 ~ XH_-18, y 2 ~ 14, z ±6)과 겹치는 부분의 범위를 구해 평평한 직사각형 홈으로 바꾼다. 모터 쪽(-x) 으로 S_EXTRA_ 만큼 더 판다.
S_EXTRA_ = 2.5
bar_py_ = Part.makeBox(XH_ - 18.0 - 26.0, 12.0, 12.0, V(26.0, 2.0, -6.0))
boxes_ = []
for sol_ in bar_py_.common(rel_).Solids:
    b_ = sol_.BoundBox
    x0_, x1_ = b_.XMin - S_EXTRA_, b_.XMax
    if sol_.CenterOfMass.z > 0:
        z0_, z1_ = b_.ZMin, 6.5
    else:
        z0_, z1_ = -6.5, b_.ZMax
    boxes_.append(Part.makeBox(x1_ - x0_, b_.YMax - 1.0, z1_ - z0_, V(x0_, 1.0, z0_)))
rel_ = boxes_[0].multiFuse(boxes_[1:]) if len(boxes_) > 1 else boxes_[0]
srel = doc.addObject("Part::Feature", "L3_SRelief"); srel.Shape = rel_; srel.Label = "L3_SRelief (슬라이더 쪽 링크 판 볼트 궤적 홈, 몸통에서 뺄 모양)"
f3.addObject(srel)
c3 = c3 + [srel]
# ---- J1 브래킷에 막대(RD) 크랭크 쪽 끝 원판이 훑는 궤적 홈 (J2 0~90, 손가락 0~PHIM_). 반지름 7 + 여유 1, 높이 막대 층(rod_y0 ~ +link_t) ± 1.5
import math as _m
_g = lambda n: doc.getObject("Params").get(n).Value
_bend = _g("bend_deg")
_ALE = []
for _i, _ph in enumerate(range(0, int(PHIM_) + 1, 5)):
    _X = C.solve_stroke(HR_, QX_, QY_, LL_, RS_, [float(_ph)])[0]
    _D = XH_ + _X - LS_ - OX_
    _ALE.append(_m.degrees(_m.acos((_D ** 2 + CR_ ** 2 - LR_ ** 2) / (2 * CR_ * _D))))
_amin = 0.0 + (_bend - max(_ALE))                      # 크랭크 끝 C 의 절대각 범위 (J2 0~90, 손가락 0~PHIM_)
_amax = 90.0 + (_bend - min(_ALE))
_cx0, _cz0 = _g("j2_off_x"), _g("zj2")
_hy = _g("rod_y0") - 1.5
_hh = _g("link_t") + 3.0
_ring = Part.makeCylinder(29.0, _hh, V(_cx0, _hy, _cz0), V(0, 1, 0)).cut(Part.makeCylinder(11.0, _hh, V(_cx0, _hy, _cz0), V(0, 1, 0)))
# 부채꼴: 각도 a 는 C 위치 = (cx0 + 20 cos a, cz0 - 20 sin a)
_wp = [V(_cx0, _hy, _cz0)] + [V(_cx0 + 60.0 * _m.cos(_m.radians(_a)), _hy, _cz0 - 60.0 * _m.sin(_m.radians(_a))) for _a in [_amin + (_amax - _amin) * _k / 24.0 for _k in range(25)]]
_wedge = Part.Face(Part.makePolygon(_wp + [_wp[0]])).extrude(V(0, _hh, 0))
_parts = [_ring.common(_wedge)]
for _a in (_amin, _amax):
    _parts.append(Part.makeCylinder(9.0, _hh, V(_cx0 + 20.0 * _m.cos(_m.radians(_a)), _hy, _cz0 - 20.0 * _m.sin(_m.radians(_a))), V(0, 1, 0)))
_rel1 = _parts[0].multiFuse(_parts[1:])
rel1 = doc.addObject("Part::Feature", "B1_RDRelief"); rel1.Shape = _rel1; rel1.Label = "B1_RDRelief (막대 크랭크 쪽 끝 원판 궤적 홈, 브래킷에서 뺄 모양)"
j1.addObject(rel1)
_oldtool = doc.getObject("B1_Bracket").Tool
_newtool = doc.addObject("Part::MultiFuse", "B1_Bracket_Holes2"); _newtool.Shapes = [_oldtool, rel1]
j1.addObject(_newtool)
if False:   # 브래킷 홈은 J2 축을 내려서 필요 없어짐 (J1 보스를 깎지 않도록 적용하지 않음)
    doc.getObject("B1_Bracket").Tool = _newtool
doc.removeObject(_newtool.Name)
doc.removeObject(rel1.Name)
solid(f3, "L_Seg2", "[링크 둘째 구간] 굽은 곳 클램프 + 연장 팔 + 갈고리 뒷벽 (첫 구간과 한 부품)", d3 + [gext1, gext2, basef], c3)

# 기구 식 (손가락 회전각 phi = j4_eff) -- 크랭크 각 ALE, 첫 구간 기준 상대각 REL = bend - ALE (둘째 구간 프레임이 뒤집혀 있어 부호가 반대)
QXE = "(Params.g3_qx * cos(Params.j4_eff) - Params.g3_qr * sin(Params.j4_eff))"
QRE = "(Params.g3_Hr + Params.g3_qx * sin(Params.j4_eff) + Params.g3_qr * cos(Params.j4_eff))"
SXE = "(%s - sqrt(Params.g3_Ll ^ 2 - (%s - Params.g3_rs) ^ 2))" % (QXE, QRE)
DE = "(Params.g3_xH + %s - Params.g3_Ls - Params.l3_len)" % SXE
ALE = "acos((%s ^ 2 + Params.g3_c ^ 2 - Params.g3_Lr ^ 2) / (2 * Params.g3_c * %s))" % (DE, DE)
REL = "(Params.bend_deg - %s)" % ALE
# 크랭크 K3 (J1 프레임, J2 축 A 위, H3 핀에 클램프, 회전각 = j2 + j3): 판 y = yf3 - rot_off - link_t ~ yf3 - rot_off, 보스 바깥(-y)
k3p = part("K3_Pivot", "K3_Pivot (J3 크랭크: J2 축 위, 절대각 = j2 + j3)", {"x": "Params.j2_off_x", "z": "Params.zj2"}, parent=j1)
k3p.Placement.Rotation = App.Rotation(V(0, 1, 0), 0); k3p.setExpression(".Placement.Rotation.Angle", "Params.j2_eff + " + REL)
k3 = part("K3_Frame", "K3_Frame (크랭크, X 둘레 180° 뒤집음)", {"y": "Params.yf3 - Params.rot_off2"}, rot=App.Rotation(V(1, 0, 0), 180), parent=k3p)
ak, ck = rotor_end(k3, "K3A", "0 mm", +1)
bark = box(k3, "K3_Bar", "0 mm", "0 mm", "-Params.link_w / 2", "Params.crank_len", "Params.link_t", "Params.link_w")
dk = cyl(k3, "K3_EndDisc", "y", "Params.crank_len", "0 mm", "0 mm", "7 mm", "Params.link_t")
postk = cyl(k3, "K3_Post", "y", "Params.crank_len", "Params.link_t", "0 mm", "4 mm", "(Params.yf3 - Params.rot_off2) - (Params.rod_y0 + Params.link_t) - 0.5 mm - Params.link_t")
ck += [cyl(k3, "K3_CHole", "y", "Params.crank_len", "-1 mm", "0 mm", "Params.mc_m3_d / 2", "(Params.yf3 - Params.rot_off2) - (Params.rod_y0 + Params.link_t) + 1 mm")]
solid(k3, "K3_Part", "[크랭크] J3 서보가 돌리는 팔 (길이 crank_len)", ak + [bark, dk, postk], ck)

# 막대 (J2 프레임, L2 와 평행): C = A + crank_len*(방향 L3) 에서 D = C + l2_len. 층 y = rod_y0 ~ +link_t
rdf = part("RD_Frame", "RD_Frame (막대: L2 와 평행, 크랭크 끝 C 에서 L3 의 점 D 까지)",
           {"x": "Params.crank_len * cos(" + REL + ")", "y": "Params.rod_y0", "z": "-Params.crank_len * sin(" + REL + ")"}, parent=j2)
barr = box(rdf, "RD_Bar", "0 mm", "0 mm", "-Params.rod_w / 2", "Params.l2_len", "Params.link_t", "Params.rod_w")
dc = cyl(rdf, "RD_DiscC", "y", "0 mm", "0 mm", "0 mm", "7 mm", "Params.link_t")
dd = cyl(rdf, "RD_DiscD", "y", "Params.l2_len", "0 mm", "0 mm", "7 mm", "Params.link_t")
cr = [cyl(rdf, "RD_HoleC", "y", "0 mm", "-1 mm", "0 mm", "Params.mc_m3_d / 2", "Params.link_t + 2 mm"),
      cyl(rdf, "RD_HoleD", "y", "Params.l2_len", "-1 mm", "0 mm", "Params.mc_m3_d / 2", "Params.link_t + 2 mm")]
solid(rdf, "RD_Part", "[막대] 길이 l2_len, 크랭크와 L3 를 잇는 평행 막대", [barr, dc, dd], cr)

# ---- 안쪽 정지 스페이서(링, 별도 출력) ----
def ring(parent, name, axis, x, y, z, label, h="Params.spacer_h"):
    o1 = cyl(parent, name + "_Out", axis, x, y, z, "Params.spacer_od / 2", h)
    sx, sy, sz = x, y, z
    if axis == "y":
        sy = "(" + y + ") - 1 mm"
    else:
        sz = "(" + z + ") - 1 mm"
    o2 = cyl(parent, name + "_In", axis, sx, sy, sz, "Params.pin_hole_d / 2", "(%s) + 2 mm" % h)
    r = doc.addObject("Part::Cut", name); r.Base = o1; r.Tool = o2; r.Label = label
    parent.addObject(r)
    return r


ring(j1, "Spacer_J1", "z", "0 mm", "0 mm", "Params.z_r1 + Params.link_t", "[스페이서 J1] 링 Ø17 × 12, 별도 출력", "Params.spacer1_h")
ring(j2, "Spacer_J2", "y", "0 mm", "Params.yf2 + Params.rot_off2 - Params.spacer2_h", "0 mm", "[스페이서 J2] 링 Ø17 × 15.5, 별도 출력", "Params.spacer2_h")
ring(j1, "Spacer_J3", "y", "Params.j2_off_x", "Params.yf3 - Params.rot_off2", "Params.zj2", "[스페이서 J3] 링 Ø17 × 15.5, 별도 출력", "Params.spacer2_h")

# ---- J4 그리퍼: H4(MG996R 케이스)를 L3 끝 고정판(+y 쪽)에 볼트로 고정 ----
ring(f3, "Spacer_J4", "y", "Params.l3_len", "-4 mm", "0 mm", "[스페이서 J4] 링 Ø17 × 4.0 (둘째 구간 판과 J4 크랭크 사이), 별도 출력", "4 mm")
cyl(f3, "Pin_J4", "y", "Params.l3_len", "-25.5 mm", "0 mm", "Params.pin_d / 2", "36.5 mm").Label = "Pin_J4 (Ø6, 둘째 구간 보스에 클램프, 갈고리 크랭크가 이 위에서 돈다)"
# 굽은 곳 핀 빠짐 방지 칼라 (별도 출력): J4 크랭크 보스 바깥에 0.5 mm 띄워 핀 끝에 고정나사로 조임
# 칼라: D컷 없는 둥근 샤프트도 물도록 슬릿 + M3 클램프 볼트로 조이는 방식 (다른 회전판 보스와 같은 방식). 클램프 볼트 위치 x -5.8, 반 높이 sqrt(8.5² - 5.8²) = 6.2
solid(f3, "Collar_J4", "[칼라 J4] Ø17 × 8, 굽은 곳 핀 끝 빠짐 방지 (슬릿 + M3×12 클램프 볼트), 별도 출력",
      [cyl(f3, "Collar_J4_Out", "y", "Params.l3_len", "-25 mm", "0 mm", "8.5 mm", "8 mm")],
      [cyl(f3, "Collar_J4_Pin", "y", "Params.l3_len", "-26 mm", "0 mm", "Params.pin_hole_d / 2", "10 mm"),
       box(f3, "Collar_J4_Slit", "Params.l3_len - 9.5 mm", "-26 mm", "-0.5 mm", "9.5 mm", "10 mm", "Params.slit_w"),
       cyl(f3, "Collar_J4_CHole", "z", "Params.l3_len - 5.8 mm", "-21 mm", "-7.2 mm", "Params.mc_m3_d / 2", "14.4 mm"),
       hexp(f3, "Collar_J4_CNut", "z", "Params.l3_len - 5.8 mm", "-21 mm", "-7.2 mm", "Params.mc_nut_depth + 1 mm"),
       cyl(f3, "Collar_J4_CHead", "z", "Params.l3_len - 5.8 mm", "-21 mm", "6.2 mm - Params.head_rec_depth", "Params.head_rec_d / 2", "Params.head_rec_depth + 1 mm")])
# 기구 식 (손가락 회전각 phi = j4_eff)
QXE = "(Params.g3_qx * cos(Params.j4_eff) - Params.g3_qr * sin(Params.j4_eff))"
QRE = "(Params.g3_Hr + Params.g3_qx * sin(Params.j4_eff) + Params.g3_qr * cos(Params.j4_eff))"
SXE = "(%s - sqrt(Params.g3_Ll ^ 2 - (%s - Params.g3_rs) ^ 2))" % (QXE, QRE)                 # 슬라이더 앞 핀 S 의 X (힌지 기준)
DE = "(Params.g3_xH + %s - Params.g3_Ls - Params.l3_len)" % SXE                                # 뒤 핀 R 의 X - 서보 축 X
ALE = "acos((%s ^ 2 + Params.g3_c ^ 2 - Params.g3_Lr ^ 2) / (2 * Params.g3_c * %s))" % (DE, DE)   # 크랭크 각 (서보 각도)
def plain_end(frame, pre, x0):
    d = cyl(frame, pre + "_Disc", "y", x0, "0 mm", "0 mm", "10 mm", "Params.link_t")
    bo = cyl(frame, pre + "_Boss", "y", x0, "Params.link_t", "0 mm", "8 mm", "Params.boss_h")
    return [d, bo], [cyl(frame, pre + "_PinHole", "y", x0, "-1 mm", "0 mm", "Params.pin_hole_d / 2", "Params.link_t + Params.boss_h + 2 mm")]


# (1) 크랭크: 굽은 곳 핀 Pb 위에서 헐겁게 돈다

j4p = part("J4_Pivot", "J4_Pivot (서보 크랭크: H4 핀 둘레 회전, 각도 = 링크 기구에서 계산)", {"x": "Params.l3_len"}, parent=f3)
j4p.Placement.Rotation = App.Rotation(V(0, 1, 0), 0); j4p.setExpression(".Placement.Rotation.Angle", ALE)
jf = part("J4_Frame", "J4_Frame (X 둘레 180° 뒤집음: 보스가 바깥 -y)", {"y": "Params.link_t - Params.rot_off"}, rot=App.Rotation(V(1, 0, 0), 180), parent=j4p)
aj, cj = plain_end(jf, "J4A", "0 mm")
arm4 = box(jf, "J4_Arm", "0 mm", "8 mm", "-4 mm", "Params.g3_c", "4 mm", "8 mm")
armd = cyl(jf, "J4_ArmEnd", "y", "Params.g3_c", "8 mm", "0 mm", "5 mm", "4 mm")
cj += [cyl(jf, "J4_KHole", "y", "Params.g3_c", "7 mm", "0 mm", "Params.mc_m3_d / 2", "6 mm")]
solid(jf, "J4_Part", "[크랭크] 서보 핀 클램프 + 크랭크 팔 (길이 g3_c)", aj + [arm4, armd], cj)
# (2) 막대: K 에서 슬라이더 뒤 핀 R 까지
KXE = "(Params.l3_len + Params.g3_c * cos(%s))" % ALE
KZE = "(-Params.g3_c * sin(%s))" % ALE
rod4 = part("G_RodFrame", "G_RodFrame (크랭크 막대: K 에서 R 까지)", {"x": KXE, "y": "-12.5 mm", "z": KZE}, parent=f3)
rod4.Placement.Rotation = App.Rotation(V(0, 1, 0), 0)
rod4.setExpression(".Placement.Rotation.Angle", "atan2(%s; (Params.g3_xH + %s - Params.g3_Ls) - %s)" % (KZE, SXE, KXE))
rod_sh = Part.makeBox(LR_, 4, 8, V(0, 0, -4)).fuse(Part.makeCylinder(5, 4, V(0, 0, 0), V(0, 1, 0))).fuse(Part.makeCylinder(5, 4, V(LR_, 0, 0), V(0, 1, 0)))
rod_sh = rod_sh.cut(Part.makeCylinder(1.7, 6, V(0, -1, 0), V(0, 1, 0))).cut(Part.makeCylinder(1.7, 6, V(LR_, -1, 0), V(0, 1, 0))).removeSplitter()
rodf = doc.addObject("Part::Feature", "G_Rod"); rodf.Shape = rod_sh; rodf.Label = "[크랭크 막대] 길이 g3_Lr"
rod4.addObject(rodf)
# (3) 슬라이더: 막대 R 에서 앞 귀 3개까지
sl = part("Slider_Frame", "Slider_Frame (슬라이더: 갈고리 축을 따라 앞뒤로)", {"x": "Params.g3_xH + " + SXE, "y": "Params.g3_yc"}, parent=f3)
sl_sh = Part.makeCylinder(5.5, LS_ + 7, V(-LS_ - 7, 0, 0), V(1, 0, 0))
for psi in PSI_:
    plr = App.Placement(V(0, 0, 0), App.Rotation(V(1, 0, 0), psi))
    ear = Part.makeBox(12, RS_ + 3, 8, V(-6, 0, -4)).fuse(Part.makeCylinder(3, 8, V(0, RS_, -4), V(0, 0, 1)))
    ear = ear.cut(Part.makeCylinder(1.7, 12, V(0, RS_, -6), V(0, 0, 1)))
    sl_sh = sl_sh.fuse(ear.transformed(plr.toMatrix()))
sl_sh = sl_sh.cut(Part.makeBox(14, 4.4, 14, V(-LS_ - 8, -2.2, -7))).cut(Part.makeCylinder(1.7, 14, V(-LS_, -7, 0), V(0, 1, 0))).removeSplitter()
slf = doc.addObject("Part::Feature", "Slider_Part"); slf.Shape = sl_sh; slf.Label = "[슬라이더] 갈고리 뒤쪽에서 움직임: 귀 3개 + 막대 연결 포크"
sl.addObject(slf)
# (4) 손가락 3개 + 링크 3개
link_sh = C.link_plates(LL_, 8.0, 3.0, 4.5, HOLE_)
for i, psi in enumerate(PSI_, 1):
    cl = part("Claw_%d" % i, "Claw_%d (손가락 %d: 축 둘레 %d도)" % (i, i, psi), {"x": "Params.g3_xH", "y": "Params.g3_yc"}, rot=App.Rotation(V(1, 0, 0), psi), parent=f3)
    tp = part("Tine_%d_Pivot" % i, "Tine_%d_Pivot (손가락 힌지: 각도 = j4)" % i, {"y": "Params.g3_Hr"}, parent=cl)
    tp.Placement.Rotation = App.Rotation(V(0, 0, 1), 0); tp.setExpression(".Placement.Rotation.Angle", "Params.j4_eff")
    tf = doc.addObject("Part::Feature", "Tine_%d" % i); tf.Shape = tine_sh; tf.Label = "[손가락 %d] 안쪽으로 휜 얇은 끝 + 패드 홈 + 뒤쪽 레버" % i
    tp.addObject(tf)
    lp = part("Link_%d_Pivot" % i, "Link_%d_Pivot (링크: 슬라이더 귀 S 에서 손가락 레버 Q 까지)" % i, {"x": SXE, "y": "Params.g3_rs"}, parent=cl)
    lp.Placement.Rotation = App.Rotation(V(0, 0, 1), 0)
    lp.setExpression(".Placement.Rotation.Angle", "atan2(%s - Params.g3_rs; %s - %s)" % (QRE, QXE, SXE))
    lf = doc.addObject("Part::Feature", "Link_%d" % i); lf.Shape = link_sh; lf.Label = "[링크 %d] 판 2장 (레버와 슬라이더 귀를 사이에 끼움)" % i
    lp.addObject(lf)


# ---- 볼트·너트·고정나사 (표시·간섭 확인용 고정 솔리드, 이름 Fx_*) ----
Pm = doc.getObject("Params")
g = lambda n: Pm.get(n).Value
HD_, HH_ = g("bolt_head_d"), g("bolt_head_h")
ND_, CE_, CBX_, HRD_, BR_, BH_, LT_ = g("mc_nut_depth"), g("cb_ext"), g("cb_x"), g("head_rec_depth"), g("boss_r"), g("boss_h"), g("link_t")


def hexnut(z0, z1):
    R = g("mc_nut_af") / 2 / math.cos(math.radians(30))
    pts = [V(R * math.cos(math.radians(60 * k)), R * math.sin(math.radians(60 * k)), z0) for k in range(6)]
    return Part.Face(Part.makePolygon(pts + [pts[0]])).extrude(V(0, 0, z1 - z0))


def bolt(z_seat, z_end, hd=None, hh=None):
    hd = hd or HD_; hh = hh or HH_
    sh = Part.makeCylinder(1.5, abs(z_end - z_seat), V(0, 0, min(z_seat, z_end)), V(0, 0, 1))
    z0 = z_seat - hh if z_end > z_seat else z_seat
    return sh.fuse(Part.makeCylinder(hd / 2, hh, V(0, 0, z0), V(0, 0, 1)))


def fx(frame, name, label, shapes, base, rot=None):
    s_ = shapes[0]
    for t in shapes[1:]:
        s_ = s_.fuse(t)
    o = doc.addObject("Part::Feature", "Fx_" + name); o.Shape = s_.removeSplitter(); o.Label = label
    o.Placement = App.Placement(base, rot if rot is not None else App.Rotation())
    frame.addObject(o)


def clamp_fx(frame, pre, cbase, sbase, rot, what):
    fx(frame, "Clamp_" + pre, "[클램프 볼트 M3×16 + 너트] " + what, [bolt(CE_ - HRD_, -CE_ - 0.5), hexnut(-CE_, -CE_ + ND_)], cbase, rot)
    fx(frame, "Set_" + pre, "[고정나사 M3×6 (머리 없음) + 너트] " + what, [Part.makeCylinder(1.5, BR_ - 0.2 - 3.0, V(0, 0, 3.0), V(0, 0, 1)), hexnut(BR_ - ND_, BR_)], sbase, rot)


YMB = LT_ + BH_ / 2
clamp_fx(f2, "LA", V(CBX_, YMB, 0), V(0, YMB, 0), None, "링크 첫 구간 ↔ H2 핀 (J2)")
clamp_fx(k3, "K3", V(CBX_, YMB, 0), V(0, YMB, 0), None, "아래 크랭크 ↔ H3 핀 (J3)")
ZMB = g("z_r1") - BH_ / 2
clamp_fx(j1, "B1", V(CBX_, 0, ZMB), V(0, 0, ZMB), ROT["y"], "J1 브래킷 ↔ H1 핀")
CEc_ = (8.5 ** 2 - 5.8 ** 2) ** 0.5
fx(f3, "Col_Clamp", "[칼라 클램프 볼트 M3×12 + 너트]", [bolt(CEc_ - HRD_, CEc_ - HRD_ - 12.0), hexnut(-CEc_, -CEc_ + ND_)], V(-5.8, -21, 0))
# 관절 볼트: 머리는 한쪽, 너트는 반대쪽 (스택 + 3 mm)
_stC = g("yf3") - g("rot_off2") - g("rod_y0") + 0.0 - 0.0   # 크랭크 면에서 막대 반대쪽 면까지 (막대 y -2 ~ 2 이므로 rod_y0 = -2)
fx(k3, "Bolt_C", "[M3×25 + 너트] C: 아래 크랭크 끝 ↔ 노란 막대", [bolt(0, 25.0), hexnut(_stC, _stC + 2.4)], V(g("crank_len"), 0, 0), ROT["y"])
fx(jf, "Bolt_K", "[M3×15 + 너트] K: 작은 크랭크 + 갈고리 막대 + 노란 막대", [bolt(12, -3), hexnut(-2.4, 0)], V(g("g3_c"), 0, 0), ROT["y"])
fx(sl, "Bolt_R", "[M3×14 + 너트] R: 갈고리 막대 ↔ 슬라이더", [bolt(-5.5, 8.5), hexnut(5.5, 5.5 + 2.4)], V(-g("g3_Ls"), 0, 0), ROT["y"])
for i in (1, 2, 3):
    cl_ = doc.getObject("Claw_%d" % i)
    fx(cl_, "Hinge_%d" % i, "[M3×30 + 너트] 손가락 %d 힌지" % i, [bolt(-13, 16), hexnut(13, 15.4)], V(0, g("g3_Hr"), 0))
    lp_ = doc.getObject("Link_%d_Pivot" % i)
    fx(lp_, "S_%d" % i, "[M3×18 버튼머리 + 너트] 링크 %d ↔ 슬라이더 귀" % i, [bolt(-7.5, 10.5, 5.7, 1.65), hexnut(7.5, 9.9)], V(0, 0, 0))
    fx(lp_, "Q_%d" % i, "[M3×18 버튼머리 + 너트] 링크 %d ↔ 손가락 레버" % i, [bolt(-7.5, 10.5, 5.7, 1.65), hexnut(7.5, 9.9)], V(LL_, 0, 0))

# ---- 표시용 핀 ----
cyl(j1, "Pin_J1", "z", "0 mm", "0 mm", "Params.zf1 - Params.pin_real_out", "Params.pin_d / 2", "Params.pin_real_out + 2 mm")
cyl(j2, "Pin_J2", "y", "0 mm", "Params.yf2 - 2 mm", "0 mm", "Params.pin_d / 2", "Params.pin_out2 + 2 mm")
cyl(j1, "Pin_J3", "y", "Params.j2_off_x", "Params.yf3 - Params.pin_out2", "Params.zj2", "Params.pin_d / 2", "Params.pin_out2 + 2 mm")
tcp = doc.addObject("Part::Sphere", "Marker_TCP"); tcp.Radius = 3; tcp.Label = "Marker_TCP (L3 끝 고정판 축, 그리퍼 자리표시)"
tcp.setExpression(".Placement.Base.x", "Params.g3_xH + 25 mm"); tcp.setExpression(".Placement.Base.y", "Params.g3_yc")
f3.addObject(tcp)
doc.recompute()
bad = [(o.Name, o.getStatusString()) for o in doc.Objects if "Invalid" in o.State or "Error" in str(o.State)]
print("invalid:", bad)
for nm in ("L0_Cradle", "B1_Bracket", "L_Seg1", "L_Seg2", "K3_Part", "RD_Part", "J4_Part"):
    s = doc.getObject(nm).Shape
    print(nm, "valid", s.isValid(), "solids", len(s.Solids), "vol %.0f" % s.Volume)
for a in ("chk_hub_vs_bar", "chk_body_vs_boss", "chk_boss_hub_x", "chk_pin_tips", "chk_rod_clear_h2", "chk_rod_clear_h3", "pin_out", "rotor_gap", "zf1", "z_r1", "yf2", "yf3", "rod_y0", "l3_y0"):
    print(a, sh.get(a))
doc.save()
print("SAVED", OUT)
