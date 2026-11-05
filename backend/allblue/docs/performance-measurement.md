# 백엔드 API 성능 측정 절차

쿼리를 확인해 병목을 찾고, 변경 전후를 같은 조건으로 재서 효과를 확인하는 방법을 정리합니다. k6 설치와 스크립트 인자는 [README의 부하 테스트 절](../README.md#부하-테스트-k6)을 참고합니다.
Claude Code에서는 `/perf-measure`로 같은 절차를 실행합니다.

## 원칙

- 로컬 서버와 로컬 DB에서만 측정합니다. develop·main 서버는 같은 호스트와 nginx, RDS를 공유하므로 부하를 걸지 않고, MR CI에도 넣지 않습니다.
- 한 번에 하나만 바꿉니다. 여러 개를 같이 바꾸면 무엇이 효과를 냈는지 알 수 없습니다.
- 변경 전에 `before`를 먼저 잽니다. 인덱스를 먼저 넣으면 비교할 기준이 사라집니다.
- 수치는 같은 PC, 같은 인자, 같은 서버 실행 방식에서의 전후 비교로만 씁니다.
- 서버를 재시작하면 환경이 달라질 수 있으므로, 인덱스처럼 DB만 바꾸는 변경은 서버를 그대로 두고 비교합니다. 인덱스 없음/있음을 같은 서버에서 비교하는 방법은 맨 아래에 있습니다.
- 인덱스와 무관한 엔드포인트(예: `replay`)를 대조군으로 함께 재고, 대조군이 변하면 그 비교는 쓰지 않습니다.
- `collections`, `connection_events`의 시간 인덱스는 `V4`로 추가됐습니다(결과는 "인덱스 추가 후"). 새 개선은 그 결과를 다음 `before`로 씁니다.

## 도구별 용도

| 궁금한 것 | 도구 | 얻는 값 |
|---|---|---|
| 어떤 SQL이 몇 번 나가는지 | PostgreSQL 쿼리 로그 또는 p6spy | SQL, 파라미터, DB 시간 |
| 왜 느린지, 인덱스를 타는지 | `EXPLAIN (ANALYZE, BUFFERS)` | 실행 계획, 버린 행 수 |
| 인덱스를 넣으면 어떻게 될지 | 트랜잭션 안의 임시 인덱스와 `ROLLBACK` | 데이터를 남기지 않는 사전 비교 |
| API 응답 전체가 얼마나 걸리는지 | k6 | 평균, 중앙값, p90, p95, 최대 |

p6spy는 `developmentOnly`라서 `bootRun`과 IDE 실행에서만 켜지고, 서버 이미지에는 들어가지 않습니다.
쿼리 모양은 API당 한 번 보면 되지만, 첫 요청은 초기화 쿼리가 섞이므로 예열 뒤의 로그를 봅니다. 한 번 잰 ms는 쿼리끼리 크기를 비교할 때만 쓰고, 전후 수치 비교에는 k6를 씁니다.

## 절차

### 1. 시드 넣기

행이 적으면 PostgreSQL이 인덱스가 있어도 `Seq Scan`을 고르고 모든 쿼리가 비슷하게 빨라 보입니다. 쿼리를 보기 전에 시드를 넣습니다.

**시드는 대상 테이블을 비웁니다(`TRUNCATE`).** 로컬 데이터가 필요하면 먼저 백업합니다. 백업이 커밋되지 않게 git이 무시하는 `k6/collections/results/`에 둡니다.

```bash
docker exec allblue-postgres pg_dump -U postgres -d allblue --data-only --inserts \
  -t collections -t connection_events -t robot_states > k6/collections/results/backup-before-seed.sql
```

시드는 대상마다 아래 표의 값으로 넣습니다.

```bash
docker exec -i allblue-postgres psql -U postgres -d allblue -v ON_ERROR_STOP=1 \
  -v count=100000 -v days=90 -q -f - < k6/collections/seed-collections.sql
```

되돌릴 때는 **백업한 테이블만** 비운 뒤 백업을 넣습니다. 백업에 없는 테이블을 비우면 그 데이터는 복구할 수 없습니다. 아래는 세 테이블을 모두 백업했을 때의 명령이고, 일부만 백업했다면 해당 `TRUNCATE`만 실행합니다.

```bash
docker exec allblue-postgres psql -U postgres -d allblue -v ON_ERROR_STOP=1 -c "TRUNCATE collections RESTART IDENTITY;"
docker exec allblue-postgres psql -U postgres -d allblue -v ON_ERROR_STOP=1 -c "TRUNCATE connection_events RESTART IDENTITY;"
docker exec allblue-postgres psql -U postgres -d allblue -v ON_ERROR_STOP=1 -c "TRUNCATE robot_states;"
docker exec -i allblue-postgres psql -U postgres -d allblue -v ON_ERROR_STOP=1 \
  -f - < k6/collections/results/backup-before-seed.sql
```

| 대상 | 시드 SQL | 기준 값 |
|---|---|---|
| `collections` | `k6/collections/seed-collections.sql` | `count=100000`, `days=90` |
| `connection_events` | `k6/connections/seed-connection-events.sql` | `count=10000` |
| `robot_states` | `k6/robots/seed-robot-states.sql` | `hours=24` |

- `days`를 30으로 두면 30일 조회가 시드 전체를 읽어 인덱스 효과가 드러나지 않습니다.
- `hours`는 보관 기간(기본 1일)보다 길게 주지 않습니다. 정리 작업이 측정 중에 행을 지웁니다.
- 연결 상태와 요약 시드는 `now()` 기준이므로 넣은 직후에 측정합니다.

### 2. 실제 쿼리 보기

서버를 IDE에서 띄우면 p6spy 콘솔에서 바로 볼 수 있습니다. 콘솔을 볼 수 없으면 PostgreSQL 쿼리 로그를 잠깐 켭니다.

```sql
ALTER SYSTEM SET log_min_duration_statement = 0;
SELECT pg_reload_conf();
-- API를 호출한 뒤 docker logs allblue-postgres 로 확인한다.
ALTER SYSTEM RESET log_min_duration_statement;
SELECT pg_reload_conf();
```

| 로그 | 뜻 | 다음 단계 |
|---|---|---|
| 같은 SQL이 요청 한 번에 반복됨 | 불필요한 반복 호출 | 호출 합치기 |
| 한 쿼리의 시간이 큼 | 인덱스가 없거나 읽는 범위가 넓음 | 3단계 |
| SQL은 빠른데 응답이 느림 | 엔티티 변환, 자바 계산, JSON | 프로젝션, 계산 위치 변경 |

### 3. 실행 계획 보기

로그의 파라미터를 넣어 실행 계획을 봅니다. 통계가 오래되지 않게 시드 뒤에는 `ANALYZE`를 먼저 실행합니다.

| 실행 계획 | 뜻 | 개선 방향 |
|---|---|---|
| `Seq Scan`에 `Rows Removed by Filter`가 많음 | 전체를 읽고 대부분 버림 | `WHERE` 컬럼 인덱스 |
| `Sort`에 시간을 많이 씀 | 읽은 뒤 정렬 | 정렬 순서와 같은 복합 인덱스 |
| `Index Scan`인데 `Rows Removed by Filter`가 많음 | 인덱스를 범위로 못 씀 | 쿼리 형태 변경 |
| `Index Scan`인데 반환 행이 많음 | 반환 자체가 많음 | 컬럼·행 줄이기, DB 집계 |

인덱스를 추가하기 전에 효과를 미리 볼 때는 트랜잭션 안에서 만들고 되돌립니다. 그동안 그 테이블의 쓰기가 막히므로 로컬에서만 실행합니다.

```sql
BEGIN;
CREATE INDEX tmp_collections_idx ON collections (collected_at, id);
ANALYZE collections;
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;
ROLLBACK;
```

### 4. k6로 before 측정

서버 실행 방식(p6spy 여부)을 정하고 전후에 똑같이 유지합니다. 정확한 수치가 필요하면 p6spy를 끄고 띄웁니다. `decorator.datasource.enabled`로 끄는 방식은 서버 로그에서 p6spy 줄이 사라졌는지 확인합니다.

```powershell
$env:DECORATOR_DATASOURCE_ENABLED='false'; .\gradlew.bat bootRun
```

```powershell
$env:KEEP_DATA='1'; $env:WARMUP='100'; $env:K6_SETUP_TIMEOUT='10m'; $env:SEED_DAYS='90'; $env:DEEP_PAGES='1000'; .\k6\collections\run-collections.ps1 -Count 100000 -Iterations 200 -Label before
```

```powershell
$env:KEEP_DATA='1'; $env:WARMUP='100'; $env:K6_SETUP_TIMEOUT='10m'; .\k6\connections\run-connections.ps1 -Count 10000 -Iterations 200 -Label before
```

```powershell
$env:KEEP_DATA='1'; $env:WARMUP='100'; $env:K6_SETUP_TIMEOUT='10m'; .\k6\robots\run-robots.ps1 -Hours 24 -Iterations 200 -Label before
```

- 래퍼는 실행할 때마다 시드를 다시 넣습니다. `KEEP_DATA`가 없으면 끝날 때 테이블을 비웁니다.
- `WARMUP` 기본값 10은 JIT 예열에 부족합니다.
- k6 `setup` 제한은 기본 60초라서 깊은 커서를 찾다가 넘을 수 있습니다.
- 연결 상태 측정 중에는 heartbeat 발행기를 켜 두고, 수거·로봇 측정 중에는 해당 발행기를 끕니다.
- IDE 빌드나 테스트를 함께 돌리지 않습니다. `build` 폴더가 충돌하고 수치가 흔들립니다.
- CSV 내보내기와 상세 조회는 k6 시나리오에 없습니다.

### 5. 하나만 바꾸고 after 측정

인덱스는 `V{다음 번호}__설명.sql` 새 마이그레이션으로 추가하고 서버를 재시작합니다. 그다음 같은 인자로 `-Label after-index`처럼 다시 잽니다. 재시작이 결과에 섞이면 맨 아래의 "같은 서버에서 인덱스만 바꿔 재는 방법"으로 비교합니다.

### 6. 비교

```powershell
.\k6\connections\compare-results.ps1 k6\collections\results\<이전>.json k6\collections\results\<이후>.json
```

결과 파일은 git에 올라가지 않습니다. 공유할 때는 측정 조건과 함께 수치를 MR이나 이 문서에 적습니다. 비교 스크립트는 평균, p95, 최대를 비교하며 시드 건수가 다르면 경고합니다. p6spy 상태와 다른 인자는 직접 확인합니다.

## 결과 기록 형식

측정 결과를 이 문서나 MR에 남길 때는 아래 구조를 따릅니다. 측정 이름만 적으면 어떤 요청을 쟀는지, 어떤 쿼리를 개선해야 하는지 알 수 없습니다. 예시는 아래 기준선을 참고합니다.

1. **측정 조건:** 커밋, 사용자 수, 반복 횟수, 예열 횟수, 시드 양과 기간, p6spy 상태, 발행기 상태를 적습니다.
2. **결과 표:** 측정 이름, 엔드포인트, 평균, p95, 쿼리 수, SQL 시간을 적습니다. 엔드포인트에는 HTTP 메서드와 실제 쿼리 파라미터를 적고, 값이 바뀌는 커서와 시각은 `<...>`로 설명합니다.
3. **실행 쿼리:** 엔드포인트마다 실제 실행된 SQL 전문을 적습니다. `$1` 같은 자리 표시자와 `limit + 1`처럼 값의 의미도 남기고, 같은 쿼리를 쓰는 엔드포인트는 묶습니다. 로그에서 일부만 확인했다면 코드에서 옮겼다고 밝힙니다.
4. **측정하지 않은 대상:** 제외한 엔드포인트와 이유를 적습니다.
5. **해석:** 측정값과 실행 계획 근거를 적고, 확인하지 않은 원인은 추정이라고 적습니다.

k6는 SQL을 수집하지 않습니다. `measure` 결과의 쿼리는 같은 커밋의 `inspect` 결과에서 가져오고, 없으면 `미수집`으로 적습니다.

## 기준선 (2026-11-05)

- 기준: `develop` @ `20ee557`, 사용자 1명, 엔드포인트별 200회, 예열 100회. p6spy가 켜진 IDE 서버입니다.
- 시드: `collections` 10만 건(90일), `connection_events` 1만 건, `robot_states` 17만 2,800건(24시간).
- 값은 이 PC의 결과이므로 전후 비교의 예시로만 봅니다. SQL 값은 별도 호출에서 한 번 쟀습니다.
- 이후 서버를 재시작해 잰 값과 응답 시간을 직접 비교하지 않습니다. 인덱스와 무관한 `replay`가 101ms에서 51ms가 됐기 때문입니다. 인덱스 전후 비교는 "인덱스 추가 후"의 같은 서버 결과를 씁니다.

| 측정 이름 | 엔드포인트 | 평균(ms) | p95(ms) | 쿼리 수 | SQL(ms) |
|---|---|---|---|---|---|
| `replay` | `GET /api/robots/replay` | 101.18 | 128.89 | 1 | 2.4 |
| `heatmap_30d` | `GET /api/collections/heatmap?range=30d` | 43.84 | 61.90 | 1 | 19.8 |
| `trend_30d` | `GET /api/collections/trend?range=30d` | 43.26 | 59.54 | 1 | 19.7 |
| 연결 `timeline` | `GET /api/connections/timeline` | 25.82 | 41.75 | 2 | 1.2 |
| 연결 `summary` | `GET /api/connections/summary` | 20.30 | 32.64 | 2 | 1.1 |
| `list` | `GET /api/collections?limit=20` | 16.93 | 18.96 | 1 | 11.7 |
| `list_deep` (20% 깊이) | `GET /api/collections?limit=20&cursor=<1,000페이지 뒤의 커서>` | 15.78 | 17.54 | 1 | 측정 안 함 |
| `trend_7d` | `GET /api/collections/trend?range=7d` | 13.36 | 18.27 | 1 | 7.5 |
| `list_filtered` | `GET /api/collections?limit=20&species=STARFISH&from=<7일 전>&to=<지금>` | 9.19 | 10.86 | 1 | 4.8 |
| 수거 `summary` | `GET /api/collections/summary` | 6.54 | 7.69 | 1 | 3.6 |

### 엔드포인트별 실행 쿼리

PostgreSQL 쿼리 로그에 찍힌 SQL입니다. 줄바꿈만 정리했습니다. 각 요청은 `BEGIN READ ONLY`와 `COMMIT`으로 감싸입니다.

`GET /api/collections?limit=20` (`list`)

```sql
select c1_0.id, c1_0.collected_at, c1_0.depth_m, c1_0.event_id, c1_0.image_key, c1_0.received_at, c1_0.species
from collections c1_0
order by c1_0.collected_at desc, c1_0.id desc
fetch first $1 rows only  -- limit + 1 = 21
```

`GET /api/collections?limit=20&cursor=...` (`list_deep`)

```sql
select c1_0.id, c1_0.collected_at, c1_0.depth_m, c1_0.event_id, c1_0.image_key, c1_0.received_at, c1_0.species
from collections c1_0
where c1_0.collected_at < $1 or c1_0.collected_at = $2 and c1_0.id < $3
order by c1_0.collected_at desc, c1_0.id desc
fetch first $4 rows only
```

`GET /api/collections?limit=20&species=STARFISH&from=...&to=...` (`list_filtered`)

```sql
select c1_0.id, c1_0.collected_at, c1_0.depth_m, c1_0.event_id, c1_0.image_key, c1_0.received_at, c1_0.species
from collections c1_0
where c1_0.collected_at >= $1 and c1_0.collected_at <= $2 and c1_0.species = $3
order by c1_0.collected_at desc, c1_0.id desc
fetch first $4 rows only
```

`GET /api/collections/summary` (수거 `summary`)

```sql
SELECT
	COUNT(*) FILTER (WHERE collected_at >= $1 AND species = 'STARFISH') AS "todayStarfish",
	COUNT(*) FILTER (WHERE collected_at >= $2 AND species = 'SEA_URCHIN') AS "todaySeaUrchin",
	COUNT(*) FILTER (WHERE species = 'STARFISH') AS "weekStarfish",
	COUNT(*) FILTER (WHERE species = 'SEA_URCHIN') AS "weekSeaUrchin"
FROM collections
WHERE collected_at >= $3
```

`GET /api/collections/trend?range=7d|30d`, `GET /api/collections/heatmap?range=30d` (`trend_7d`, `trend_30d`, `heatmap_30d`)

```sql
SELECT
	(collected_at AT TIME ZONE 'Asia/Seoul')::date AS "date",
	extract(hour FROM collected_at AT TIME ZONE 'Asia/Seoul')::int AS "hour",
	species AS "species",
	count(*) AS "count"
FROM collections
WHERE collected_at >= $1
GROUP BY 1, 2, 3
```

`GET /api/connections/summary`, `GET /api/connections/timeline` (연결 `summary`, `timeline`)

두 API 모두 같은 쿼리 2개를 실행합니다.

```sql
select ce1_0.id, ce1_0.changed_at, ce1_0.state
from connection_events ce1_0
where ce1_0.changed_at >= $1
order by ce1_0.changed_at, ce1_0.id;

select ce1_0.id, ce1_0.changed_at, ce1_0.state
from connection_events ce1_0
where ce1_0.changed_at < $1
order by ce1_0.changed_at desc, ce1_0.id desc
fetch first $2 rows only;
```

`GET /api/robots/replay` (`replay`)

```sql
select rs1_0.measured_at, rs1_0.depth_m, rs1_0.qw, rs1_0.qx, rs1_0.qy, rs1_0.qz, rs1_0.rc
from robot_states rs1_0
where rs1_0.measured_at between $1 and $2
order by rs1_0.measured_at
```

`GET /api/collections/export`는 k6로 재지 않았습니다. 첫 배치는 `list` 쿼리를, 이후 배치는 `list_deep` 쿼리를 `fetch first 1001 rows only`로 실행해 10만 건에서 100번 호출합니다.

### 임시 인덱스 결과

같은 날 임시 인덱스로 확인한 내용입니다.

- `(collected_at, id)`는 `list`(9.2ms → 0.03ms), `list_filtered`(7.8ms → 0.02ms), 수거 `summary`(8.6ms → 0.64ms)에 효과가 큽니다.
- Spring Data가 만드는 `A < x or (A = x and B < y)` 형태는 인덱스 범위로 쓰이지 않습니다. 80% 깊이에서 인덱스를 넣어도 8만 1건을 버리고 8.0ms가 걸렸습니다. 같은 조건을 `(A, B) < (x, y)`로 쓰면 0.04ms였습니다.
- CSV 내보내기(`GET /api/collections/export`)는 이 쿼리를 배치마다 반복합니다. 10만 건에서 쿼리 100번, SQL 약 1.1초, 응답 2.56초였습니다.
- `replay`와 연결 API는 SQL보다 애플리케이션 시간이 훨씬 큽니다.

## 인덱스 추가 후 (2026-11-05)

- 변경: `V4__create_indices.sql`로 `collections (collected_at, id)`, `connection_events (changed_at, id)`를 추가했습니다. `robot_states`는 그대로 두어 대조군으로 씁니다.
- 조건: 기준선과 같습니다(사용자 1명, 200회, 예열 100회, p6spy가 켜진 IDE 서버, 같은 시드 양과 기간).
- SQL 시간은 PostgreSQL 쿼리 로그에서 엔드포인트당 5회 평균입니다(예열 3회 뒤). 전 값은 기준선 측정, 후 값은 인덱스 추가 후 측정입니다.

### 비교 방법을 고른 과정

1. 기준선(09:31~09:33)과 서버를 재시작한 뒤 잰 `after-index`(10:40)를 비교했더니 대조군 `replay`가 101ms → 51ms로 줄었습니다. 인덱스와 무관하므로 재시작 전후 환경 차이가 섞인 비교입니다. 이 비교의 응답 시간 감소율은 쓰지 않습니다.
2. 같은 서버에서 `after-index`를 2번 더 재면 `replay`가 51.0~52.7ms로 안정적이었습니다. 반복 오차는 작고, 차이는 기준선을 잰 서버 상태에서 온 것입니다(원인은 확인하지 못했습니다).
3. 그래서 서버를 재시작하지 않고 인덱스 2개를 DROP해 `before-same-server`를 재고, 다시 만들어 `after-same-server`를 쟀습니다. 아래 결과는 이 비교입니다.

### 결과 (같은 서버, 인덱스만 변경)

| 측정 이름 | 엔드포인트 | 평균(ms) 전 → 후 | p95(ms) 전 → 후 | 쿼리 수 | SQL(ms) 전 → 후 |
|---|---|---|---|---|---|
| `list` | `GET /api/collections?limit=20` | 16.30 → 4.17 (-74%) | 17.35 → 5.28 (-70%) | 1 | 11.7 → 0.03 |
| `list_deep` (20% 깊이) | `GET /api/collections?limit=20&cursor=<1,000페이지 뒤의 커서>` | 15.42 → 5.51 (-64%) | 16.42 → 6.36 (-61%) | 1 | 미측정 → 1.37 |
| `list_filtered` | `GET /api/collections?limit=20&species=STARFISH&from=<7일 전>&to=<지금>` | 8.41 → 3.86 (-54%) | 9.24 → 4.89 (-47%) | 1 | 4.8 → 0.02 |
| 수거 `summary` | `GET /api/collections/summary` | 6.12 → 3.15 (-49%) | 6.90 → 3.90 (-43%) | 1 | 3.6 → 0.47 |
| `trend_7d` | `GET /api/collections/trend?range=7d` | 12.34 → 10.02 (-19%) | 13.89 → 11.04 (-21%) | 1 | 7.5 → 4.3 |
| `trend_30d` | `GET /api/collections/trend?range=30d` | 35.02 → 34.84 (-1%) | 37.11 → 37.43 (+1%) | 1 | 19.7 → 18.1 |
| `heatmap_30d` | `GET /api/collections/heatmap?range=30d` | 35.33 → 35.21 (0%) | 37.45 → 37.08 (-1%) | 1 | 19.8 → 19.1 |
| 연결 `summary` | `GET /api/connections/summary` | 14.22 → 12.58 (-12%) | 23.49 → 17.61 (-25%) | 2 | 1.1 → 0.57 |
| 연결 `timeline` | `GET /api/connections/timeline` | 18.15 → 16.00 (-12%) | 29.53 → 20.51 (-31%) | 2 | 1.2 → 0.52 |
| `replay` (대조군) | `GET /api/robots/replay` | 51.20 → 51.02 (0%) | 68.88 → 73.70 (+7%) | 1 | 2.4 → 2.4 |

실행 SQL은 기준선과 같고 실행 계획만 바뀌었습니다. 같은 데이터에서 `EXPLAIN (ANALYZE, BUFFERS)`로 확인한 계획입니다.

| 쿼리 | 계획 | 실행 시간 |
|---|---|---|
| `list` | `Index Scan Backward` on `idx_collections_collected_at_id`, 버퍼 3 | 0.026ms |
| `list_filtered` | `Index Scan Backward` + `species` `Filter`(버린 행 10) | 0.023ms |
| `list_deep` (20%, 현재 OR 형태) | `Index Scan Backward` + `Filter`, `Rows Removed by Filter: 20001`, 버퍼 408 | 1.39ms |
| `list_deep` (20%, `(A, B) < (x, y)` 형태) | `Index Scan Backward`, 필터 없음, 버퍼 3 | 0.044ms |
| `trend_30d` | `Bitmap Index Scan` → `Bitmap Heap Scan`, 33,331행 읽고 집계 | 21.3ms |
| 연결 최신 1건 | `Index Scan Backward` on `idx_connection_events_changed_at_id` | 0.018ms |
| 연결 최근 6시간 | `Index Scan`, 2,475행 | 0.33ms |

### 해석

- 정렬과 `LIMIT`이 있는 쿼리(`list`, `list_filtered`, 수거 `summary`)는 정렬된 인덱스를 앞에서 읽고 멈춰서 SQL이 수 ms에서 0.02~0.5ms가 됐고, 응답은 49~74% 줄었습니다. 남은 3~4ms는 쿼리 밖(변환, 직렬화, HTTP)입니다.
- `trend_30d`와 `heatmap_30d`는 변화가 없습니다. 인덱스를 써도 범위 안의 약 3만 3천 행을 읽고 집계하는 일은 같습니다. 더 줄이려면 집계 결과 캐시나 미리 집계한 테이블이 필요합니다(추정). `trend_7d`는 읽는 행이 적어 19% 줄었지만, 반복 측정의 변동(10.2~13.8ms)과 겹치는 약한 근거입니다.
- `list_deep`은 개선됐지만 쿼리 형태 때문에 20,001행을 읽고 버립니다. 깊이가 깊을수록 늘어나, 80% 깊이는 쿼리 로그 기준 5.16ms였습니다. 같은 조건을 `(collected_at, id) < (x, y)`로 쓰면 깊이와 무관하게 0.04ms 수준입니다. 이 문제는 아래 "커서 범위 조건 추가 후"에서 `collected_at` 범위 조건을 더하는 방식으로 고쳤습니다. CSV 내보내기도 같은 쿼리를 100번 반복하므로 같이 좋아집니다(재지 않음).
- 연결 API는 SQL이 이미 1ms 안팎이라 개선분이 약 0.6ms입니다. 응답이 12%(p95 25~31%) 줄었지만 1만 건에서는 효과가 작고 일부는 변동일 수 있습니다.

### 반복 측정 편차

같은 서버에서 `after-index`를 3번 쟀을 때(1차, `-r2`, `-r3`) 평균은 대부분 ±1ms 안이었습니다.

| 측정 이름 | 평균(ms) | 측정 이름 | 평균(ms) |
|---|---|---|---|
| `list` | 4.26 / 4.23 / 4.23 | 연결 `summary` | 13.39 / 14.43 / 14.31 |
| `list_deep` | 5.73 / 5.65 / 5.63 | 연결 `timeline` | 17.30 / 18.89 / 18.44 |
| `trend_30d` | 34.62 / 36.68 / 34.76 | `replay` | 51.02 / 52.72 / 52.05 |

`-r2`의 `list_filtered`(5.58), 수거 `summary`(7.29), `trend_7d`(13.75)는 한 번만 튀고 `-r3`에서 돌아왔습니다. 평균 차이가 이 정도 안에 있으면 효과로 읽지 않고, 필요하면 3회 이상 반복합니다.

### 측정하지 않은 대상

- `GET /api/collections/export`(CSV): 사용자 지정으로 제외했습니다.
- 80% 깊이 커서의 k6 측정은 없습니다.
- 쓰기 비용: 인덱스가 늘어 MQTT 수신의 `collections`·`connection_events` INSERT가 느려졌을 수 있지만, 읽기 API만 쟀습니다.

### 같은 서버에서 인덱스만 바꿔 재는 방법

로컬 DB 전용이며 Flyway 체크섬은 바뀌지 않습니다. 인덱스는 마지막에 반드시 다시 만듭니다.

```sql
DROP INDEX idx_collections_collected_at_id;
DROP INDEX idx_connection_events_changed_at_id;
-- k6를 -Label before-same-server 로 측정한 뒤
CREATE INDEX idx_collections_collected_at_id ON collections (collected_at ASC, id ASC);
CREATE INDEX idx_connection_events_changed_at_id ON connection_events (changed_at ASC, id ASC);
-- 다시 -Label after-same-server 로 측정
```

## 커서 범위 조건 추가 후 (2026-11-05, `cursor-bound`)

- 변경: 커서가 있는 요청에 `collected_at <= 커서 시각`(ASC는 `>=`) 조건을 한 번 더 붙였습니다(`CollectionQueryConditions.toSpecification`, 목록 조회와 CSV 내보내기 공통). 인덱스는 `V4` 그대로입니다.
- 이유: Spring Data의 keyset 조건 `A < x OR (A = x AND B < y)`는 `Index Cond`가 아니라 `Filter`로만 걸려서 커서 앞의 행을 읽고 버렸습니다. 논리적으로 중복인 `A <= x`가 인덱스 시작 위치를 정해 줍니다.

### 실행 계획 (80% 깊이, 커서 앞 8만 건, 같은 DB)

| 쿼리 형태 | 계획 | 버퍼 | 실행 시간 |
|---|---|---|---|
| OR만 (변경 전) | `Index Scan Backward` + `Filter`, `Rows Removed by Filter: 80001` | 1,620 | 6.27ms |
| OR + `collected_at <= x` (변경 후) | `Index Cond: (collected_at <= x)` + `Filter`, `Rows Removed by Filter: 1` | 3 | 0.049ms |
| `(collected_at, id) < (x, y)` (참고) | `Index Cond: (ROW(collected_at, id) < ROW(x, y))` | 3 | 0.087ms |

### 실제 나가는 SQL (PostgreSQL 쿼리 로그)

서버를 `./gradlew bootRun`으로 띄우고 80% 깊이 커서로 호출했습니다. 컬럼 목록은 줄였습니다.

```sql
-- GET /api/collections?limit=20&cursor=<80% 깊이>             0.040ms
select ... from collections c1_0
where c1_0.collected_at <= $1
  and (c1_0.collected_at < $2 or c1_0.collected_at = $3 and c1_0.id < $4)
order by c1_0.collected_at desc, c1_0.id desc
fetch first $5 rows only

-- GET /api/collections?limit=20&species=STARFISH&cursor=...  0.053ms
... where c1_0.species = $1 and c1_0.collected_at <= $2 and (c1_0.collected_at < $3 or c1_0.collected_at = $4 and c1_0.id < $5) ...

-- GET /api/collections?limit=20&order=ASC&cursor=...         0.026ms
... where c1_0.collected_at >= $1 and (c1_0.collected_at > $2 or c1_0.collected_at = $3 and c1_0.id > $4)
    order by c1_0.collected_at, c1_0.id fetch first $5 rows only
```

80% 깊이 커서의 SQL 시간은 5.16ms에서 0.040ms가 됐습니다.

### k6 결과

| 측정 이름 | 평균(ms) | p95(ms) |
|---|---|---|
| `list` | 4.99 | 7.18 |
| `list_deep` (20% 깊이) | 3.86 | 5.67 |
| `list_filtered` | 4.16 | 6.21 |
| 수거 `summary` | 3.16 | 4.59 |
| `trend_7d` | 11.04 | 16.00 |
| `trend_30d` | 45.47 | 62.34 |
| `heatmap_30d` | 46.65 | 63.12 |
| `replay` (대조군) | 103.11 | 133.02 |

- 이 측정은 `bootRun` 서버를 새로 띄워 쟀고, 대조군 `replay`가 103ms로 기준선(101ms)과 같은 수준입니다. 같은 서버에서 쟀던 직전 측정(51ms)보다 환경이 느려서, 절대값을 `after-same-server`와 직접 비교하지 않습니다. 이 서버로 변경 전 코드를 재지 않았으므로 코드 변경만의 응답 시간 효과는 분리하지 못했습니다.
- 같은 실행 안에서 비교하면 `list_deep` 평균이 `list`보다 낮습니다(3.86 대 4.99). 변경 전에는 `list_deep`이 `list`의 1.3배 수준이었습니다(5.51 대 4.17, 5.73 대 4.26). 20% 깊이에서는 읽어서 버리던 행이 약 2만 건이라 원래 차이가 작았습니다.
- 효과가 큰 곳은 깊은 커서입니다. 실행 계획과 쿼리 로그 기준으로 80% 깊이에서 SQL이 5~7ms에서 0.05ms 수준이 됐습니다. 이 깊이의 k6 시나리오는 없습니다.
- CSV 내보내기(`GET /api/collections/export`)는 같은 조건을 쓰지만 사용자 지정으로 재지 않았습니다.

### 확인한 테스트

`CollectionQueryConditionsTest`(Testcontainers)가 같은 `collected_at` 행이 페이지 경계에 걸려도 빠지거나 겹치는 행이 없는지, 필터와 ASC/DESC가 맞는지 확인합니다.

## CSV 내보내기 배치 크기 (2026-11-05)

`GET /api/collections/export`는 메모리를 아끼려고 `EXPORT_BATCH_SIZE`건씩 읽어 바로 쓰기 때문에, 배치가 작으면 쿼리가 많아져 응답이 느려집니다. 배치 크기를 바꿔 시간과 메모리를 쟀습니다.

### 방법

- 데이터: `collections` 10만 건(90일), 응답 8.4MB. 인덱스는 `V4`, 커서 범위 조건 적용 후 코드입니다.
- 서버: `bootJar`를 `java -Xms512m -Xmx512m -jar`로 직접 띄웠습니다. p6spy가 없고, 배치 크기마다 서버를 다시 띄웠습니다. 측정용으로 `EXPORT_BATCH_SIZE`를 시스템 프로퍼티에서 읽게 임시로 바꿨다가 되돌렸습니다.
- 순차 측정: 크기마다 예열 3회 뒤 7회씩, 오름차순과 내림차순으로 두 번 훑어 크기당 14회입니다. 걸린 시간은 curl `time_total`, 할당량과 GC는 `/actuator/prometheus` 차이입니다.
- 동시 측정: `-Xmx192m`에서 내보내기 8건을 동시에 걸고 3라운드, 서버 로그의 `Export Completed`와 `OutOfMemoryError` 수로 판정했습니다.

### 순차 결과 (한 번에 1건, 힙 512MB)

| 배치 | 쿼리 수 | 평균(s) | 중앙값(s) | 표준편차 | 할당(MB) | GC 시간(ms) |
|---|---|---|---|---|---|---|
| 100 | 1,000 | 2.68 | 2.67 | 0.22 | 580 | 11.1 |
| 250 | 400 | 1.49 | 1.45 | 0.18 | 471 | 10.1 |
| 500 | 200 | 0.96 | 0.92 | 0.09 | 428 | 9.1 |
| 1,000 | 100 | 0.73 | 0.74 | 0.12 | 386 | 8.9 |
| 2,000 | 50 | 0.65 | 0.66 | 0.08 | 409 | 9.1 |
| 5,000 | 20 | 0.60 | 0.60 | 0.02 | 309 | 6.6 |
| 10,000 | 10 | 0.44 | 0.45 | 0.10 | 336 | 4.6 |
| 25,000 | 4 | 0.42 | 0.41 | 0.11 | 354 | 5.0 |
| 100,000 | 1 | 0.51 | 0.48 | 0.10 | 324 | 33.1 |

- 시간은 배치가 커질수록 줄다가 5,000~10,000 근처에서 멈춥니다. 1,000 → 5,000에서 18% 줄고, 5,000 이후에는 표준편차(0.1) 안의 차이입니다. 25,000이 오름차순 0.31s, 내림차순 0.53s로 갈릴 만큼 흔들립니다.
- 100,000(한 번에 전부)은 시간이 더 빠르지 않고 GC 시간이 5~7배로 늘었습니다.
- 측정 중 힙 사용량 최댓값(약 330MB)은 가비지가 섞여 크기별 차이가 없어서 메모리 지표로 쓰지 않았습니다.

### 동시 8건 결과 (힙 192MB)

| 배치 | 완료 | OOM | 3라운드 소요(s) |
|---|---|---|---|
| 1,000 | 24/24 | 0 | 1.86 / 1.42 / 1.31 |
| 5,000 | 24/24 | 0 | 1.69 / 1.31 / 1.20 |
| 10,000 | 24/24 | 0 | 2.26 / 1.79 / 1.54 |
| 25,000 | 5/24 | 7 | 4.33 / 120(시간 초과) / 120 |
| 100,000 | 0/24 | 17 | 5.74 / 120 / 120 |

- 25,000부터는 동시 요청에서 힙이 부족해 `OutOfMemoryError`가 나고 요청이 멈춥니다. 10,000까지는 이 조건에서 모두 끝났습니다.
- 스크립트의 HTTP 코드 집계는 동시에 같은 파일에 쓰다가 일부가 유실돼 쓰지 않았고, 서버 로그의 완료 횟수로 판정했습니다.

### 결정

`EXPORT_BATCH_SIZE`는 **5,000**을 권합니다.

- 쿼리가 100번에서 20번으로 줄고, 순차 시간은 0.73s에서 0.60s이며 가장 빠른 값(0.42~0.44s)과 0.2s 안팎입니다.
- 동시 8건에서 가장 빨랐고(1.2~1.7s), 실패 한계(25,000)와 5배 떨어져 있습니다. 10,000은 한계와 2.5배뿐입니다.
- 한 번에 읽는 5,000건은 엔티티로 메모리에 올라오므로, 동시 내보내기가 많거나 힙이 작은 서버에서는 오히려 작은 값이 안전합니다.

### 한계

- 10만 건 하나의 데이터에서 잰 값입니다. 행이 늘면 배치가 클수록 한 배치에 쌓이는 양이 그대로여서 순서는 같지만, 절대 시간은 비례해 늘어납니다.
- 한 PC에서 순차는 힙 512MB, 동시는 192MB로 쟀습니다. 서버(EC2 등)의 실제 힙과 동시 요청 수에 맞춰 다시 확인해야 합니다.
- DB와 같은 PC라 네트워크 지연이 없습니다. 원격 DB에서는 쿼리 횟수의 비용이 더 커져 큰 배치가 유리해집니다.
- 현재 코드의 값(1,000)은 바꾸지 않았습니다.
