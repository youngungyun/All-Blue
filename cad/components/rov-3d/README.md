# All Blue 수중 로봇(ROV) — 웹용 3D 모델

웹 대시보드에서 three.js로 띄울 3D 모델이다. 2026-11-17에 찍은 실물 사진을 보고 외형을 맞췄다. 치수는 사진에서 눈대중으로 잡은 값이다.

| 파일 | 내용 |
| --- | --- |
| `scripts/build_rov_model.py` | 모델 생성 스크립트 (Blender 5.2) |
| `models/rov.blend` | 편집용 Blender 파일 |
| `models/rov.glb` | three.js용 glTF 바이너리 (약 1.5만 삼각형). `frontend/allblue/public/models/robot.glb`로 복사해 쓴다 |

## 다시 만들기

```bash
cd cad/components/rov-3d
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python scripts/build_rov_model.py -- models [미리보기 폴더]
cp models/rov.glb ../../../frontend/allblue/public/models/robot.glb
```

미리보기 폴더를 주면 4방향 렌더(`rov-three-quarter/side/front/top.png`)도 만든다. 치수는 스크립트 위쪽 상수만 고친다. Blender에서 손으로 고친 내용은 다시 만들면 덮어쓰인다.

Blender 화면 안에서 보려면 Scripting 탭에서 `scripts/build_rov_model.py`를 열고 Run Script를 누른다. 지금 장면의 오브젝트를 지우고 모델만 만들며, 파일은 쓰지 않는다.

## 외형

- 몸체: 투명 아크릴 관(바깥 지름 110 × 길이 380 mm). 앞뒤 끝에 흰 칼라와 홈 파인 조임 링
- 전면(+X): 투명 반구 돔, 안쪽에 흰 십자 브래킷과 카메라
- 후면: 흰 원뿔 꼬리, 검은 핀 4개(+자 배치), 덕트형 추진기 1개(파란 날개)
- 앞쪽 조임 밴드(양옆 나사 귀)
- 사진의 받침대(납추 트레이·새들)는 로봇 본체가 아니라서 넣지 않았다
- 내부: 검은 테이프로 감은 부품과 배선(관이 투명해서 보인다)

## 좌표계

- Blender: 원점 = 아크릴 관 중심, **+X 전방**(돔·카메라), **+Z 위**, 단위 m
- glTF(three.js): Y-up으로 내보내므로 **+X 전방, +Y 위, +Z = 로봇 오른쪽**(Blender의 -Y)
- 대시보드 자세 계산(`frontend/allblue/src/lib/attitude.ts`)도 x 전방, z 위 기준이다. 로봇 IMU 쿼터니언을 three.js에 적용할 때는 z-up → y-up 축 변환이 필요하다.

## 노드 구조

```
ROV
├─ Hull_Tube                    투명 아크릴 관
├─ Flange_Front_*, Flange_Rear_* 칼라·조임 링
├─ Dome                         전면 돔 + 카메라 브래킷
├─ Band                         앞쪽 조임 밴드
├─ Tail                         원뿔, Fin_1..4, Thruster(덕트·모터·날개)
└─ Internals                    내부 부품·배선
```

## 확정되지 않은 것

- 모든 치수는 사진 눈대중 값(`ESTIMATED`)이다. 실측하면 스크립트 위쪽 상수를 고쳐 다시 만든다.
- 내부 부품(테이프 감은 모듈, 배선)은 위치·모양을 대략만 맞췄다.
- 예전 개념 모델(로봇팔·포집망·추진기 4개)은 실물과 달라 뺐다. 로봇팔이 달리면 다시 넣는다.
