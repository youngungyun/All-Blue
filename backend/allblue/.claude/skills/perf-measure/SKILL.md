---
name: perf-measure
description: ALL Blue 백엔드 API 성능을 로컬에서 측정한다. 사용자가 "성능 측정해줘", "쿼리랑 실행 시간 확인해줘", "k6로 재줘", "before 측정해줘", "전후 비교해줘"처럼 실행 측정을 요청하면 사용한다. 시드 확인과 백업 뒤 쿼리·실행 계획 분석(analyze-query-plans) 또는 k6 측정(run-k6-measure)을 순서대로 맡기거나 결과를 비교하고, .claude/workspace에 저장된 결과를 취합해 summary.md로 보고한다. 코드 리뷰만 필요하면 /review-code를 쓴다. 코드와 마이그레이션은 고치지 않고 develop·main 서버에는 실행하지 않는다.
argument-hint: "inspect [대상] [제외:이름] | measure <라벨> [대상] [제외:이름] | compare <이전.json> <이후.json> (대상은 collections, connections, robots, 생략하면 전체)"
allowed-tools: Agent, AskUserQuestion, Read, Write, Grep, Glob, PowerShell(Get-CimInstance *), PowerShell(.\k6\connections\compare-results.ps1 *), Bash(git status *), Bash(git rev-parse *), Bash(git branch *), Bash(date *), Bash(docker exec allblue-postgres pg_dump *), Bash(docker ps), Bash(docker ps *), Bash(k6 version), Bash(curl -s -m 5 http://localhost:8080/actuator/health), Bash(./k6/connections/compare-results.sh *)
---

# 성능 측정 (메인 에이전트)

쿼리와 실행 계획을 확인하고, k6로 변경 전후를 같은 조건에서 비교합니다. 절차와 판단 기준은 [docs/performance-measurement.md](../../../docs/performance-measurement.md)가 기준이고 이 스킬은 그 절차를 실행합니다.
서브 에이전트는 다른 서브 에이전트를 부를 수 없으므로 이 오케스트레이션은 반드시 메인 대화에서 실행합니다. 결과 전달은 `.claude/workspace/README.md` 규칙을 따릅니다.

실행 폴더: `.claude/workspace/perf-{date +%Y%m%d-%H%M%S}/`

## 1. 인자 해석

| 모드 | 하는 일 |
|---|---|
| `inspect` | 시드 후 API별 쿼리와 실행 계획을 확인합니다 |
| `measure <라벨>` | k6로 측정합니다. 라벨은 `before`, `after-index`처럼 영문 소문자와 하이픈으로 씁니다 |
| `compare <이전> <이후>` | 결과 JSON 두 개를 비교합니다. 2단계의 1번만 실행하고 3단계로 건너뜁니다 |

- 인자가 없으면 `AskUserQuestion`으로 모드를 묻습니다.
- 대상을 생략하면 세 대상 모두입니다. 대상과 테이블은 `collections`→`collections`, `connections`→`connection_events`, `robots`→`robot_states`입니다.
- `제외:`로 받은 API는 호출하지 않습니다. 이름이 시나리오마다 다르므로 `scope.md`에는 경로로 적습니다(예: `제외:export`→`/api/collections/export`). 경로를 특정할 수 없으면 `AskUserQuestion`으로 묻습니다.
- 사용자가 조건을 따로 정하면(건수, 제외 대상) 그 값을 따릅니다. 임시 인덱스 후보는 사용자가 정한 값을 쓰고, 없으면 비교하지 않습니다.

## 2. 사전 확인과 scope.md

1. `git rev-parse --short HEAD`, `git branch --show-current`, `git status --porcelain`으로 기준 커밋, 브랜치, dirty 여부를 구합니다.
2. 환경을 확인합니다. 하나라도 실패하면 측정하지 않고 `summary.md`(`status: 실행 불가`)에 이유를 적어 보고합니다.
   - `BASE_URL`은 `http://localhost:8080`만 허용합니다. 다른 주소를 요청받으면 멈춥니다.
   - `curl -s -m 5 http://localhost:8080/actuator/health`가 `UP`이어야 합니다. 서버를 대신 띄우거나 끄지 않습니다.
   - `docker ps`에 `allblue-postgres`가 있어야 합니다.
   - `measure`면 `k6 version`이 성공해야 합니다.
3. 서버 실행 방식을 확인합니다. PowerShell의 `Get-CimInstance Win32_Process`로 `AllblueApplication` 프로세스의 명령줄을 봅니다.
   - classpath가 명령줄에 그대로 있고 `p6spy`가 없으면 `꺼짐`입니다.
   - `p6spy`가 있으면 환경 변수로 껐을 수 있으므로 `AskUserQuestion`으로 묻습니다.
   - 판단할 수 없으면 `미확인`으로 적습니다.
4. `measure`면 발행기 상태를 `AskUserQuestion`으로 확인해 적습니다. 연결 상태 측정은 heartbeat 발행기를 켜고, 수거·로봇 측정은 해당 발행기를 끈 상태가 기준입니다.
5. `inspect`와 `measure`는 항상 시드합니다. `AskUserQuestion`으로 확인합니다.
   - 비워지는 테이블, 현재 행 수, 백업 경로를 함께 보여 줍니다.
   - 사용자가 이번 요청에서 이미 시드를 지시했으면 다시 묻지 않고 표시만 합니다.
6. `inspect`면 현재 `log_min_duration_statement` 값을 조회합니다. 행 수와 설정은 `psql`로 조회하며 기본 권한 확인을 거칩니다.
7. `<실행 폴더>/scope.md`에 공통 frontmatter(`agent: perf-measure`)와 다음을 씁니다. 이 Write가 실행 폴더를 만듭니다.
   ```markdown
   # 성능 측정 범위
   - 브랜치·커밋: <브랜치> @ <commit> (커밋하지 않은 변경: 있음|없음)
   - 모드와 라벨: inspect | measure <라벨>
   - 대상: collections, connections, robots
   - 제외: <API 경로, 없으면 없음>
   - 서버: BASE_URL=http://localhost:8080, p6spy 켜짐|꺼짐|미확인
   - 발행기: <heartbeat, 수거, 로봇 상태. measure일 때>
   - 조건: collections Count=100000 Days=90, connections Count=10000, robots Hours=24, Iterations=200, WARMUP=100, K6_SETUP_TIMEOUT=10m, DEEP_PAGES=1000 (KEEP_DATA=1)
   - 쿼리 로그 원래 값: <inspect일 때 log_min_duration_statement>
   - 임시 인덱스 후보: <사용자가 정한 값. 예: collections(collected_at, id), 없으면 없음>
   - 백업: <경로>
   - 주의: 코드 수정 금지. 측정 중 다른 빌드 금지.
   ```
8. 대상 테이블을 한 명령으로 실행 폴더에 백업합니다. 실패하면 시드하지 않습니다.
   ```bash
   docker exec allblue-postgres pg_dump -U postgres -d allblue --data-only --inserts -t collections -t connection_events -t robot_states > <실행 폴더>/backup-before-seed.sql
   ```
   대상이 일부면 그 테이블의 `-t`만 씁니다.

## 3. 모드별 실행

병렬로 부르지 않습니다. 두 작업은 같은 테이블을 시드하고 서로의 측정값을 흔듭니다. 프롬프트는 다음만 넣습니다.

> 실행 폴더: `.claude/workspace/perf-{시각}/`. `scope.md`를 읽고 작업한 뒤 결과를 `<결과 파일>`에 저장하세요. 코드는 수정하지 마세요.

| 모드 | subagent_type | 결과 파일 |
|---|---|---|
| `inspect` | `analyze-query-plans` | `analyze-query-plans.md` |
| `measure` | `run-k6-measure` | `run-k6-measure.md` |

`compare`는 에이전트 없이 메인이 실행합니다.

1. `.\k6\connections\compare-results.ps1 <이전> <이후>` 또는 `./k6/connections/compare-results.sh <이전> <이후>`를 실행합니다.
2. 두 JSON의 `seedCount`, `iterations`, `baseUrl`, `pageSize`, `deepPages`를 비교합니다. 다르면 결과 앞에 경고합니다.
3. `.claude/workspace/perf-*/summary.md`에서 두 JSON 경로로 p6spy 상태, 시드 일수, 예열 횟수, 발행기를 찾습니다. 결과 JSON에 없는 값이므로 여기서 비교합니다. 다르거나 찾을 수 없으면 경고합니다.
4. **대조군을 확인합니다.** 변경과 무관한 엔드포인트(인덱스 변경이면 `replay`)의 평균이 5% 넘게 달라졌으면 서버 재시작 같은 환경 차이가 섞인 비교입니다. 그 비교의 응답 시간 감소율을 개선 효과로 쓰지 않고 경고합니다.
5. 환경 차이가 의심되고 변경이 인덱스뿐이면, 서버를 두고 인덱스만 `DROP`/`CREATE`해 다시 재는 방법을 제안합니다(docs/performance-measurement.md 맨 아래). 인덱스를 지우는 것은 DB를 바꾸는 일이므로 `AskUserQuestion`으로 확인받은 뒤에만 하고, 끝나면 인덱스가 다시 있는지 `pg_indexes`로 확인합니다. 한 번 잰 값의 편차를 알려면 같은 조건으로 2번 이상 반복합니다.

## 4. 결과 읽고 검증

서브 에이전트의 응답이 아니라 **결과 파일을 읽어서** 정리합니다.

- 파일이 없거나 `status`가 `완료`가 아니면 통과로 간주하지 않고 그대로 보고합니다.
- `inspect`는 에이전트가 실패해도 쿼리 로그 설정이 `scope.md`의 원래 값인지, `tmp_` 인덱스가 남지 않았는지 메인이 직접 조회합니다. 설정이 다르면 `ALTER SYSTEM RESET log_min_duration_statement`와 `pg_reload_conf()`로 되돌리고, 그래도 다르면 사용자에게 알립니다.
- 제외한 API를 호출한 흔적이 있으면 보고에 적습니다.
- 한 번 잰 ms를 전후 개선 수치처럼 쓰지 않습니다. 확인하지 않은 원인은 추정이라고 적습니다.

## 5. summary.md 저장과 보고

`<실행 폴더>/summary.md`에 공통 frontmatter(`agent: perf-measure`, `result: 완료|일부 완료|실행 불가`)와 다음을 저장하고, 같은 내용을 사용자에게 보여 줍니다.

```markdown
## 성능 측정 결과: <모드> <라벨>

- 조건: <커밋, 시드 양과 일수, 반복 수, 예열 횟수, p6spy 상태, 발행기, 제외 대상>
- 결과 파일: <measure는 k6 JSON 경로, inspect는 실행 폴더>

### 수치
| 측정 이름 | 엔드포인트 | 평균 | 중앙값 | p95 | 최대 | 쿼리 수 | SQL |

### 엔드포인트별 실행 쿼리
(엔드포인트마다 SQL 전문. 같은 쿼리는 묶고, 없으면 미수집)

### 측정하지 않은 대상
- 엔드포인트와 이유

### 해석
- 병목별 근거와 확인 여부

### 다음 단계
- 한 번에 하나만 바꾸는 개선 후보

### 로컬 상태
- 시드 잔존 여부, 백업 경로
- 복구 명령: 이번에 백업한 테이블만 비우는 명령과 이번 백업 경로를 직접 적습니다(형식은 docs/performance-measurement.md의 1단계)
```

형식은 `docs/performance-measurement.md`의 "결과 기록 형식"을 따릅니다. `measure`의 쿼리는 같은 커밋이고 `dirty: false`인 최신 `perf-*/analyze-query-plans.md`에서 가져오고, 없으면 `미수집`으로 적습니다. 끝에 다음 행동을 한 가지만 제안합니다.

## 하지 않을 것

- 코드, 마이그레이션, `build.gradle`, k6 스크립트 수정. 개선은 측정 뒤 사용자 요청으로 진행합니다.
- develop·main 서버나 CI에서 실행, 서버 재시작, 사용자가 제외한 API 호출.
- 확인 없는 시드, 백업 없는 시드, `before` 측정 전 인덱스 추가(이미 추가된 인덱스의 전후 비교는 DROP/CREATE로 합니다).
- `.env` 계열 파일 읽기.
- 결과 파일 커밋, 커밋과 push.
