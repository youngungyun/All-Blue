# All Blue 수중 로봇(ROV) — 웹용 개념 3D 모델

웹 대시보드에서 three.js로 띄울 **개념 검토용** 3D 모델이다. 로봇 외형이 아직 확정되지 않아서, 치수는 `../manipulator`(FreeCAD 로봇팔 개념 모델)를, 겉모양은 중간발표 자료(흰색 어뢰형 몸체, 전면 카메라·LED, 하부 포집망, 후면 추진기 4개, 상부 테더)를 따랐다.

| 파일 | 내용 |
| --- | --- |
| `scripts/build_rov_model.py` | 모델 생성 스크립트 (Blender 5.2) |
| `models/rov-concept.blend` | 편집용 Blender 파일 |
| `models/rov-concept.glb` | three.js용 glTF 바이너리 (약 1.7만 삼각형, 0.76 MB) |

## 다시 만들기

```bash
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python scripts/build_rov_model.py -- models [미리보기 폴더]
```

미리보기 폴더를 주면 4방향 렌더(`rov-three-quarter/side/front/top.png`)도 만든다. 치수는 스크립트 위쪽 상수만 고친다. Blender에서 손으로 고친 내용은 다시 만들면 덮어쓰인다.

Blender 화면 안에서 보려면 Scripting 탭에서 `scripts/build_rov_model.py`를 열고 Run Script를 누른다. 지금 장면의 오브젝트를 지우고 모델만 만들며, 파일은 쓰지 않는다(저장·glTF 내보내기는 메뉴에서 직접 한다).

## 좌표계

- Blender: 원점 = 본체 중심, **+X 전방**(카메라·로봇팔), **+Z 위**, 단위 m
- glTF(three.js): Y-up으로 내보내므로 **+X 전방, +Y 위, +Z = 로봇 오른쪽**(Blender의 -Y)
- 대시보드 자세 계산(`frontend/allblue/src/lib/attitude.ts`)도 x 전방, z 위 기준이다. 로봇 IMU 쿼터니언을 three.js에 적용할 때는 z-up → y-up 축 변환이 필요하다.

## 노드 구조 (three.js에서 이름으로 찾아 움직인다)

```
ROV
├─ Hull_*, Camera_*, LED_*       본체·전면부
├─ Thruster_1..4                 추진기 (덕트·허브·날개 3개). 날개는 Thruster_n_Blade_*
├─ Tether_*                      테더 연결부와 케이블 일부
├─ Net                           포집망 (테두리 + 그물)
└─ Arm                           로봇팔 장착점 (본체 하단, x = 50 mm)
   └─ Arm_J1_BaseYaw             [Z 회전]
      └─ Arm_J2_ShoulderPitch    [Y 회전, +면 아래로]
         └─ Arm_J3_ElbowPitch    [Y 회전, +면 아래로 접힘]
            └─ Gripper           (접근 방향 = 로컬 +X)
               └─ Finger_1..3    120° 간격
                  └─ Finger_n_Hinge  [Z 회전 = 벌림 각도]
```

- 기본 자세: J1 0°, J2 30°, J3 60°(그리퍼 수직 하향), 그리퍼 26°(최대 개방). three.js의 회전 축은 위의 Y-up 변환을 따른다(Blender Y → three.js -Z).
- 관절은 빈 노드(Empty)라 부품을 건드리지 않고 `rotation`만 바꾸면 하위 부품이 함께 움직인다.

## 확정되지 않은 것

- 본체 치수(지름 120 × 길이 300 mm)는 참조 형상이고, 앞 반구·뒤 원뿔·추진기 배치·포집망 크기는 임의로 정했다(스크립트의 `ASSUMED`).
- 추진기 4개는 뒤쪽에 X자로 두었다. 실제 추진 방향(수평·수직 조합)이 정해지면 배치와 방향을 고친다.
- 부력 제어 피스톤과 임베디드 보드는 몸체 안이라 모델에 넣지 않았다.
