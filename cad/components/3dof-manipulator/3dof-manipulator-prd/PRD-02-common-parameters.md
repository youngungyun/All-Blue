# PRD-02 — 공통 파라미터 체계

| 항목 | 내용 |
| --- | --- |
| 문서 버전 | v0.3 (FreeCAD 작업 완료 — 사용자 부분 검증 반영) |
| 작성일 | 2026-10-21 |
| 상태 | **완료** — 사용자가 일부 직접 확인하고 PRD-03 진행을 승인 (검증 범위는 §10.4) |
| 선행 문서 | [PRD-00](PRD-00-overview.md) §7·§8, [PRD-01](PRD-01-load-budget.md) |

---

## 1. 목적과 범위

모든 모듈이 같은 기준값을 참조하도록 **공통 파라미터 문서**를 만든다.

| 포함 | 제외 |
| --- | --- |
| 공통 Spreadsheet 구성과 열·상태 규칙 | 하우징·관절 형상 |
| 체결 규격표와 연쇄 변경 구조 (M3 → M4) | 인터페이스 치수 확정 (TBD 유지) |
| 출력 공차, 보유 구매 부품, 서보 참조값 | MG90S 실측 (PRD-03) |
| 인터페이스 파라미터 **목록** 정의 (IF-01 ~ IF-08) | 부하 예산 시트 (PRD-01 v0.2에서 필요 시) |
| 모듈 문서가 공통값을 참조하는 방식 검증 | |

> **TBD와 ASSUMED의 구분**
> - **TBD** = 값이 없는 미확정 항목. 모델링에 쓸 수 없다.
> - **ASSUMED** = 임시값을 가진 항목. 모델링에 쓸 수 있지만 검증 대상이다.
>
> **원칙: 정해지지 않은 값은 숫자를 넣지 않는다.** TBD 항목은 행만 만들고 값·alias를 비워 둔다. alias가 없으면 다른 문서에서 참조할 수 없으므로, 확정되지 않은 값이 형상에 몰래 들어가는 것을 막는다. 값이 필요해지는 PRD에서 ASSUMED로 승격하고 사용자 승인을 받는다.

---

## 2. 생성할 파일

| 파일 | 내용 | 비고 |
| --- | --- | --- |
| `cad/components/3dof-manipulator/common/arm-std.FCStd` | 공통 파라미터 Spreadsheet 6개 | 형상 없음 |
| `cad/components/3dof-manipulator/common/arm-std-demo.FCStd` | 참조 방식 검증용 체결 시편 Body 1개 (§7) | 출력 가능 (공차 시편 겸용, 선택) |
| `cad/components/3dof-manipulator/common/scripts/build-arm-std.py` | 위 파일 생성 스크립트 (재현 기록용) | 기존 파일이 있으면 덮어쓰지 않고 중단 |

- 기존 `manipulator`(개념 모델), `motor-case`(MG996R) 파일은 열거나 수정하지 않는다.
- FreeCAD 문서 내부 이름은 파일 이름을 따른다: `arm_std` (하이픈은 밑줄로 바뀜).

---

## 3. Spreadsheet 공통 규칙

### 3.1 열 구성 (모든 시트 동일)

| 열 | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- |
| 내용 | 이름 (alias 표시용 텍스트) | **값 (alias가 붙는 셀)** | 단위 | 상태 | 출처 | 설명 |

- 1행은 머리글, 섹션 사이에는 구분 행(`--- 섹션 ---`)을 둔다.
- 값은 단위를 포함해 입력한다 (`=3.4 mm`). 각도는 `deg`.

### 3.2 상태 표시

| 상태 | 셀 배경색 | 의미 |
| --- | --- | --- |
| GIVEN | 파랑 | 규격서·제품 설명·요구사항 값. 실측 전 확정 아님 |
| MEASURED | 초록 | 실측값 (출처 열에 측정일·도구) |
| CALC | 회색 | 다른 셀에서 계산된 값 (직접 수정 금지) |
| ASSUMED | 노랑 | 임시 가정값 — 검증 대상 |
| TBD | 빨강 | 미정 — **값·alias 없음** |

FreeCAD에서 시트를 열면 색으로 상태를 바로 구분할 수 있게 한다.

### 3.3 alias 이름 규칙

- 접두사로 분류한다: `fs_` 체결, `tol_` 공차, `prt_` 출력 조건, `shaft_` / `brg_` / `seal_` / `gland_` / `cable_` 구매 부품, `srv_` 서보, `if_` 인터페이스, `chk_` 검사, `t_` 규격표 원본.
- FreeCAD alias는 셀 주소처럼 보이면 안 된다 (`M3`, `AB12` 불가). 그래서 규격표는 `t_m3_clear`처럼 쓴다.

### 3.4 검사 셀 (`chk_*`)

- 조건을 만족하면 0 이상, 위반하면 **음수**가 되도록 만든다 (기존 motor-case의 `PG9Margin*` 방식 계승).
- 검사 셀은 모두 각 시트의 `--- 검사 ---` 섹션에 모아 둔다.

---

## 4. Spreadsheet 구성 (`arm-std.FCStd`)

| 시트 | 역할 | 이후 사용처 |
| --- | --- | --- |
| `Fastener` | 체결 규격 선택 + ISO 규격표 + 출력용 파생 치수 | 모든 체결부 |
| `Tolerance` | FDM 끼움 공차 | 모든 맞춤부 |
| `Print` | 출력 조건 (노즐, 층 높이, 최소 벽두께) | 모든 출력 부품 |
| `Parts` | 보유 구매 부품 치수 (축, 626ZZ, 오일실, PG9, 케이블) | PRD-04, 05, 10 |
| `Servo` | 서보 참조 치수 (MG90S) | PRD-03, 04 |
| `Interface` | 표준 인터페이스 IF-01 ~ 08 파라미터 목록 | PRD-04 이후 |

### 4.1 `Fastener` — 체결 규격 연쇄 구조

```text
[선택]   fs_size = 3                      ← 사용자가 바꾸는 유일한 값 (ASSUMED)
            │
[규격표]  t_m2_* … t_m5_*   (ISO 원본값, GIVEN)
            │  fs_size에 따라 한 열을 선택
[선택값]  fs_d, fs_clear, fs_head_d, fs_head_h, fs_nut_af, fs_nut_t, fs_washer_d   (CALC)
            │  + Tolerance / Print 시트
[출력용]  fs_hole_d, fs_cbore_d, fs_cbore_h, fs_nut_pocket_af, fs_nut_pocket_t,
          fs_nut_corner_d, fs_edge_min, fs_boss_min_d, fs_trap_t_min   (CALC)
            │
[검사]    chk_fs_size (지원 규격인지), …
```

**규격표 (GIVEN, ISO 규격 공칭값)**

| 항목 | M2 | M2.5 | M3 | M4 | M5 | 출처 |
| --- | --- | --- | --- | --- | --- | --- |
| 관통 구멍 (medium) | 2.4 | 2.9 | 3.4 | 4.5 | 5.5 | ISO 273 |
| 머리 지름 (육각 렌치 볼트) | 3.8 | 4.5 | 5.5 | 7.0 | 8.5 | ISO 4762 |
| 머리 높이 | 2.0 | 2.5 | 3.0 | 4.0 | 5.0 | ISO 4762 |
| 너트 대변 | 4.0 | 5.0 | 5.5 | 7.0 | 8.0 | ISO 4032 |
| 너트 두께 | 1.6 | 2.0 | 2.4 | 3.2 | 4.7 | ISO 4032 |
| 와셔 외경 | 5.0 | 6.0 | 7.0 | 9.0 | 10.0 | ISO 7089 |
| 열압입 인서트 구멍 | — | — | — | — | — | **TBD** (제품마다 다름, 사용 여부 TBD-09) |

**파생 치수 (CALC)**

| alias | 식 | 의미 |
| --- | --- | --- |
| `fs_hole_d` | `fs_clear + tol_hole` | 출력 관통 구멍 |
| `fs_cbore_d` / `fs_cbore_h` | `fs_head_d + tol_cbore` / `fs_head_h + tol_depth` | 볼트 머리 카운터보어 |
| `fs_nut_pocket_af` / `fs_nut_pocket_t` | `fs_nut_af + tol_nut` / `fs_nut_t + tol_depth` | 육각 너트 포켓 |
| `fs_nut_corner_d` | `fs_nut_pocket_af / cos(30°)` | 너트 포켓 꼭짓점 지름 |
| `fs_edge_min` | `max(fs_washer_d; fs_nut_corner_d) / 2 + prt_wall_min` | 구멍 중심 ~ 부품 가장자리 최소 거리 |
| `fs_boss_min_d` | `2 · fs_edge_min` | 체결 보스 최소 지름 |
| `fs_trap_t_min` | `fs_nut_pocket_t + prt_wall_min` | 너트 포켓이 있는 부위 최소 두께 |

> **M3 → M4 변경**: `fs_size`를 3에서 4로 바꾸면 위 모든 파생값이 바뀐다. 이후 모듈 형상은 이 파생값만 참조하므로 구멍, 너트 포켓, 카운터보어, 최소 두께가 함께 바뀐다. 모듈 쪽 실제 두께가 `fs_trap_t_min`보다 작아지면 해당 모듈의 `chk_*`가 음수가 된다.

- 규격 선택은 FreeCAD 식의 조건 연산(`fs_size == 3 ? t_m3_clear : …`)으로 구현한다. 지원하지 않는 값(예: 6)을 넣으면 `chk_fs_size`가 음수가 된다.
- 지금은 체결 역할을 **하나(`fs_`)**만 둔다. 서보 고정 나사처럼 다른 규격이 필요해지면 같은 구조를 접두사만 바꿔(`fs2_`) 복제한다.

### 4.2 `Tolerance` (전부 ASSUMED — 공차 시편으로 보정 예정)

| alias | 초기값 | 의미 | 근거 |
| --- | --- | --- | --- |
| `tol_hole` | 0.1 mm | 관통 구멍 추가 여유 (FDM 구멍은 작게 나옴) | ASSUMED |
| `tol_cbore` | 0.4 mm | 카운터보어 지름 여유 | ASSUMED |
| `tol_nut` | 0.2 mm | 너트 포켓 대변 여유 | ASSUMED |
| `tol_depth` | 0.2 mm | 포켓·카운터보어 깊이 여유 | ASSUMED |
| `tol_slide` | 0.3 mm | 미끄럼 끼움 (뚜껑 등, 편측) | ASSUMED — 기존 MG996R 하우징 값 |
| `tol_brg_seat` | — | 베어링 압입 시트 | **TBD** (시편 측정 후) |
| `tol_seal_bore` | — | 오일실 압입 구멍 | **TBD** (시편 측정 후) |

### 4.3 `Print` (ASSUMED)

| alias | 초기값 | 의미 |
| --- | --- | --- |
| `prt_nozzle` | 0.4 mm | 노즐 지름 |
| `prt_layer` | 0.2 mm | 층 높이 |
| `prt_wall_min` | 1.6 mm | 구조부 최소 벽 (= 노즐 × 4) |
| `prt_wall_seal` | — | 수밀 벽 최소 두께 — **TBD** (PRD-04, 기존 MG996R 하우징은 4 mm) |
| 출력 재료 | — | **TBD** (TBD-05) |

### 4.4 `Parts` — 보유 구매 부품

| alias | 값 | 상태 | 출처 |
| --- | --- | --- | --- |
| `shaft_d` | 6 mm | GIVEN | 보유 축 (실측 시 MEASURED로 갱신) |
| 축 길이, D컷 여부, 수량 | — | TBD | TBD-07 |
| `brg_id` / `brg_od` / `brg_w` | 6 / 19 / 6 mm | GIVEN | 626ZZ 규격 |
| 626ZZ 보유 수량 | — | TBD | J1-A 채택 시 추가 구매 여부와 연관 |
| `seal_id` / `seal_od` / `seal_w` | 6 / 16 / 5 mm | GIVEN | TC 6×16×5 |
| 오일실 허용 압력, 수량 | — | TBD | 제품 사양 확인 |
| `gland_thread_d` | 15.2 mm | GIVEN | 기존 motor-case 파라미터 설명 (PG9 나사 외경) |
| `gland_hole_d` | 15.5 mm | ASSUMED | 기존 motor-case 값 |
| 글랜드 육각 대변, 높이, 적용 케이블 범위 | — | TBD | 실측 |
| 케이블 외경 | — | TBD | 실측 |

### 4.5 `Servo` — 서보 참조값

| alias | 값 | 상태 |
| --- | --- | --- |
| `srv_name` | MG90S (텍스트) | — |
| `srv_body_w` | 12.5 mm | GIVEN (참고값, 확정 아님) |
| `srv_body_l` | 22.4 mm | GIVEN (참고값) |
| `srv_mount_l` | 31.8 mm | GIVEN (참고값) |
| `srv_total_h` | 32.9 mm | GIVEN (참고값) |
| `srv_stall_torque` | 1.8 kgf·cm @6V | GIVEN (제품 설명) |
| 출력축 중심 위치, 스플라인 규격, 장착 구멍 간격·지름, 장착 탭 두께·높이, 케이블 인출 위치 | — | **TBD** (PRD-03 실측) |

> 서보 교체 시: 이 시트의 값만 새 서보로 바꾸고, PRD-03·04처럼 서보에 직접 의존하는 모듈만 다시 검토한다 (PRD-00 §7.2 서보 교체 원칙).

### 4.6 `Interface` — 인터페이스 파라미터 목록

**PRD-02에서는 목록과 소속만 정하고 치수는 넣지 않는다.** 치수가 이미 정책으로 정해진 항목만 다른 시트를 참조한다.

| IF | 파라미터 | PRD-02 상태 | 값이 정해지는 PRD |
| --- | --- | --- | --- |
| IF-01 하우징 탭 | `if_lug_fs` = `Fastener.fs_size` | CALC (참조) | — |
| | 탭 개수, 피치, 두께, 위치 | TBD | PRD-04 |
| IF-02 출력축 | `if_shaft_d` = `Parts.shaft_d` | CALC (참조) | — |
| | 돌출 길이, 평면/핀 가공 | TBD | PRD-04·05 |
| IF-03 허브·플랜지 | PCD, 볼트 수, 플랜지 두께 | TBD | PRD-05 |
| IF-04 클레비스·피벗 | 내폭, 피벗 볼트 규격, 동축 기준 | TBD | PRD-05·06 |
| IF-05 링크 끝단 | 축간 길이 정의, 끝단 패턴 | TBD | PRD-07 |
| IF-06 본체 장착 | 본체 지름 (개념 모델 Ø120 참조), 볼트 패턴 | TBD | PRD-10 |
| IF-07 그리퍼 장착 | 장착면 패턴 | TBD | PRD-11 |
| IF-08 케이블 경로 | 케이블 외경, 클립 간격 | TBD | PRD-10 |

---

## 5. 모듈 문서에서 공통값을 쓰는 방식

```text
arm-std.FCStd (공통)          housing-mg90s.FCStd (예: PRD-04)
┌──────────────┐               ┌────────────────────────────┐
│ Fastener      │──참조──▶     │ Params (로컬 시트)           │
│ Parts / Servo │               │  hsg_lug_hole = arm_std#    │
│ Tolerance …   │               │     Fastener.fs_hole_d      │
└──────────────┘               │  hsg_wall = 4 mm (모듈 고유) │
                               └─────────────┬──────────────┘
                                             │ 형상은 로컬 Params만 참조
                                     Sketch / Pad / Pocket
```

- **공통 / 모듈 고유 분리**: 로컬 `Params`는 두 섹션으로 나눈다.
  - `공통 참조` 섹션: 공통 문서와 **같은 alias 이름**을 쓰고, 값은 `arm_std#...` 참조(CALC)다. 여기서 수정하지 않는다.
  - `모듈 고유` 섹션: **모듈 접두사**(`demo_`, `hsg_`, `l2_` …)를 붙인다. 이 모듈에서만 정하는 값이다.
- **형상(Sketch·Feature)은 로컬 `Params`만 참조한다.** 공통 문서를 직접 참조하는 것은 로컬 `Params`뿐이다.
  - 장점: 참조 방식(문서 간 식 / 스크립트 동기화)을 바꿔도 로컬 `Params`만 고치면 된다.
- 문서 간 식 참조 문법: `arm_std#Fastener.fs_hole_d`.
- **확인할 위험**: FreeCAD는 참조 대상 문서가 열려 있어야 값을 갱신한다. PRD-02에서 실제로 시험한다 (§7). 문제가 있으면 대안으로 바꾼다.
  - 대안: 스크립트가 공통값을 로컬 `Params`에 복사하고, 출처 열에 "synced from arm_std" 표기.

---

## 6. 작업 방식

1. FreeCAD MCP로 `arm-std.FCStd`를 새로 만들고 시트 6개를 채운다 (§4).
2. 상태별 배경색, 열 너비, 머리글을 적용한다.
3. 같은 과정을 `scripts/build-arm-std.py`로 저장한다 (재현 기록, 기존 파일 덮어쓰기 금지).
4. `arm-std-demo.FCStd`를 만들어 참조 방식을 검증한다 (§7).
5. 두 파일을 저장한 뒤 GUI에서 열어 둔 상태로 확인을 요청한다.

---

## 7. 검증용 체결 시편 (`arm-std-demo.FCStd`)

참조 구조가 실제로 동작하는지 눈으로 확인하기 위한 작은 Body다. 로봇팔 부품이 아니다.

```text
   ┌─────────────────────────┐
   │  ◎        ⬡        ○    │   ◎ 카운터보어 구멍  ⬡ 너트 포켓  ○ 관통 구멍
   └─────────────────────────┘   두께 = fs_trap_t_min + 여유,  구멍 간격 = 2 · fs_edge_min
```

- 로컬 `Params` 시트 → `arm_std#Fastener.*` 참조 → Sketch → Pad / Pocket.
- 블록 길이·두께·구멍 간격이 모두 체결 파생값으로 정해지므로, `fs_size`를 바꾸면 시편 전체가 바뀐다.
- 출력하면 **공차 시편**으로도 쓸 수 있다. 실제 볼트·너트를 끼워 보고 `tol_*`을 MEASURED로 보정한다 (선택).

---

## 8. 완료 조건과 확인 항목

| # | 확인 항목 | 방법 | 기대 결과 |
| --- | --- | --- | --- |
| C-01 | 시트 6개와 열 구성 | `arm-std`의 각 시트 열기 | §3.1 열 구성, 상태별 배경색 |
| C-02 | TBD 항목 | TBD 행 확인 | 값·alias 없음 |
| C-03 | 체결 연쇄 변경 | `Fastener.fs_size` 3 → 4 → 재계산 | 선택값·파생값이 M4 값으로 바뀜 |
| C-04 | 잘못된 규격 | `fs_size` = 6 | `chk_fs_size` 음수 |
| C-05 | 문서 간 참조 | 두 문서를 연 상태에서 `fs_size` 변경 → `arm-std-demo` 재계산 | 시편 구멍·포켓·두께 변경 |
| C-06 | 참조 문서가 닫힌 경우 | `arm-std`를 닫고 `arm-std-demo`만 다시 열기 | FreeCAD 동작 기록 (자동으로 열림 / 경고 / 오류) → §5 방식 확정 |
| C-07 | 시편 Body 유효성 | Body 형상 검사 | 오류 없음 |
| C-08 | 원래 값 복원 | `fs_size` = 3으로 되돌리고 저장 | 초기 상태 |

## 9. 사용자 확인 필요 사항

| ID | 질문 |
| --- | --- |
| Q-01 | 파일 위치를 `cad/components/3dof-manipulator/common/`으로 해도 되는가 |
| Q-02 | 기본 체결 규격 M3 (ASSUMED)로 시작해도 되는가 — 보유 볼트 규격(TBD-09)이 다르면 알려 달라 |
| Q-03 | 검증용 체결 시편(`arm-std-demo`)을 만들어도 되는가 |
| Q-04 | 생성 스크립트를 `scripts/`에 함께 저장할 것인가 (FCStd가 원본, 스크립트는 재현 기록) |
| Q-05 | 공차 초기값(§4.2)과 출력 조건(§4.3)을 ASSUMED로 시작해도 되는가 |

---

## 10. 작업 결과 (2026-10-21, FreeCAD 1.1.4)

### 10.1 생성 파일

| 파일 | 내용 |
| --- | --- |
| `cad/components/3dof-manipulator/common/arm-std.FCStd` | 시트 6개: `Fastener`, `Tolerance`, `Print`, `Parts`, `Servo`, `Interface` (문서 내부 이름 `arm_std`) |
| `cad/components/3dof-manipulator/common/arm-std-demo.FCStd` | `Params` 시트 + `Demo_Body` (내부 이름 `arm_std_demo`) |
| `cad/components/3dof-manipulator/common/scripts/build-arm-std.py` | 생성 스크립트. 대상 파일이 하나라도 있으면 중단 |

`Demo_Body` 구성: `Demo_BlockSketch` → `Demo_BlockPad` → `Demo_HoleSketch` → `Demo_HolePocket` (관통 3개) → `Demo_CboreSketch` → `Demo_CborePocket` (왼쪽, 윗면) → `Demo_NutSketch` → `Demo_NutPocket` (가운데, 아랫면 육각).
스케치 4개 모두 완전 구속이고, 모든 치수 구속·Pad·Pocket 길이는 로컬 `Params` alias를 참조한다 (형상에 직접 입력한 수치 없음).

### 10.2 자동 검증 결과

| # | 항목 | 결과 |
| --- | --- | --- |
| C-01 | 시트 구성, 상태 색 | 6개 시트 생성, 수식 오류 셀 0 |
| C-02 | TBD 항목 | 값·alias 없음 |
| C-03 | M3 → M4 | 시트값과 **3D 형상 모두 변경** (아래 표). 형상 유효, 오류 상태 객체 0 |
| C-03b | M4 → M3 복원 | M3 초기값과 동일하게 복원 (부피 1538.05 mm³), 오류 0 |
| C-04 | `fs_size` = 6 | `chk_fs_size` = -1. **형상은 오류 없이 계산됨** (구멍 Ø0.1) — §10.3 참고 |
| C-05 | 문서 간 참조 갱신 | `arm_std` 값이 바뀌면 `arm_std_demo`의 `Params`가 자동으로 Touched → 재계산하면 반영 |
| C-06 | 참조 문서가 닫힌 경우 | `arm-std-demo.FCStd`만 열어도 FreeCAD가 `arm_std`를 **자동으로 함께 연다**. 값 정상, 이후 변경도 반영 (별도 FreeCADCmd 프로세스에서 확인, 저장 안 함) |
| C-07 | Body 유효성 | `isValid` True, 단일 솔리드 |
| C-08 | 저장 상태 | `fs_size` = 3으로 저장 |

| 값 | M3 | M4 |
| --- | --- | --- |
| 관통 구멍 `fs_hole_d` | 3.5 | 4.6 |
| 카운터보어 지름 / 깊이 | 5.9 / 3.2 | 7.4 / 4.2 |
| 너트 포켓 깊이 / 꼭짓점 지름 | 2.6 / 6.58 | 3.4 / 8.31 |
| 시편 길이 × 폭 × 두께 | 30.6 × 10.2 × 5.8 | 36.6 × 12.2 × 6.8 |
| `chk_demo_trap` / `chk_demo_cbore` | 1.6 / 1.0 | 1.8 / 1.0 |

### 10.3 확인된 사항과 한계

- **문서 간 참조 방식 확정**: §5의 `arm_std#Sheet.alias` 방식으로 진행한다. 스크립트 동기화 대안은 쓰지 않는다.
- 문서 간 참조를 넣으려면 **두 문서가 모두 저장되어 있어야 한다** (FreeCAD 제약). 새 모듈 문서는 만든 직후 먼저 저장한다.
- **지원하지 않는 규격을 넣어도 형상은 오류 없이 이상한 값으로 계산된다.** 잘못된 값을 알려주는 것은 `chk_*` 셀뿐이다. 따라서 규격을 바꾼 뒤에는 `chk_*` 셀을 확인해야 한다.
- 공차(`tol_*`)·출력 조건(`prt_*`)은 ASSUMED 초기값이다. 시편을 출력해 볼트·너트를 끼워 보고 MEASURED로 갱신할 수 있다 (선택).

### 10.4 검증 범위 구분 (자동 검증 vs 사용자 직접 검증)

| 항목 | 자동 검증 (Claude, FreeCAD 스크립트) | 사용자 직접 검증 (FreeCAD GUI) |
| --- | --- | --- |
| M4 관통 구멍 지름 (`fs_size` = 4) | 4.6 mm | **측정: 반지름 2.30 mm, 지름 4.60 mm — 일치** |
| 그 외 M4 형상 (카운터보어, 너트 포켓, 시편 외형) | 값 확인함 (§10.2) | 직접 측정하지 않음 |
| M3 복원 (M4 → M3) | 부피·치수·오류 0 확인함 | 직접 측정하지 않음 |
| 지원하지 않는 규격(6)의 `chk_fs_size` | -1 확인함 | 직접 확인 안 함 |
| 문서 간 참조 갱신, 문서 자동 열림 | 확인함 | M4 변경 후 시편 구멍이 따라 바뀐 것은 위 측정으로 간접 확인 |

> 사용자 직접 검증은 **관통 구멍 1개의 M4 치수**뿐이다. 나머지는 자동 검증 결과를 기준으로 유지하며, 이후 PRD에서 필요하면 추가로 직접 확인한다.

### 10.5 정정 기록 (2026-10-21, A3 작업 중 발견)

- C-08 "`fs_size` = 3으로 저장"은 **PRD-02 작업 직후 시점에는 맞았지만**, 이후 사용자가 FreeCAD에서 M4 검증을 하며 바꿔 둔 `fs_size` = 4 상태가 **PRD-04 S1 마무리 때 `arm-std.FCStd`를 저장하면서 함께 저장**되어, 파일에는 한동안 `fs_size` = 4가 들어 있었다 (16:29 ~ A3 작업 중 발견 시점).
- 영향 범위: PRD-03·PRD-04 S1·A2는 `fs_*` 값을 쓰지 않아 **형상 영향 없음**. A3 링크의 체결 구멍만 M4 크기(Ø4.6)로 계산되어 있었다. 발견 후 **`fs_size` = 3으로 복원하고 `arm-std.FCStd`와 `arm-concept.FCStd`를 다시 저장**했다. 승인된 기본 규격은 M3 (ASSUMED)이다.
- 재발 방지: 여러 문서를 함께 저장하기 전에 `fs_size`, `fs_hole_d`를 확인한다 (이후 작업 절차에 반영).

