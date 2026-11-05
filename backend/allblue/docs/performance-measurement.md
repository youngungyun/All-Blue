# 백엔드 API 성능 측정 절차

쿼리를 확인해 병목을 찾고, 변경 전후를 같은 조건으로 재서 효과를 확인하는 방법을 정리합니다. k6 설치와 스크립트 인자는 [README의 부하 테스트 절](../README.md#부하-테스트-k6)을 참고합니다.
Claude Code에서는 `/perf-measure`로 같은 절차를 실행합니다.

## 원칙

- 로컬 서버와 로컬 DB에서만 측정합니다. develop·main 서버는 같은 호스트와 nginx, RDS를 공유하므로 부하를 걸지 않고, MR CI에도 넣지 않습니다.
- 한 번에 하나만 바꿉니다. 여러 개를 같이 바꾸면 무엇이 효과를 냈는지 알 수 없습니다.
- 변경 전에 `before`를 먼저 잽니다. 인덱스를 먼저 넣으면 비교할 기준이 사라집니다.
- 수치는 같은 PC, 같은 인자, 같은 서버 실행 방식에서의 전후 비교로만 씁니다.
- `changed_at` 인덱스는 비교를 위해 일부러 넣지 않았습니다. `before`를 잰 뒤에 추가합니다.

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

인덱스는 `V{다음 번호}__설명.sql` 새 마이그레이션으로 추가하고 서버를 재시작합니다. 그다음 같은 인자로 `-Label after-index`처럼 다시 잽니다.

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
