#!/usr/bin/env bash
# 수거 기록 API(목록, 요약, 추이, 히트맵) 응답 속도 측정 (macOS, Linux). 시드 데이터를 넣고 k6를 실행한 뒤 리포트를
# k6/collections/results/에 저장하고, 끝나면 시드한 데이터를 정리한다.
#
# 사용법: ./k6/collections/run-collections.sh [시드 건수=10000] [엔드포인트별 요청 횟수=100] [라벨]
#   예) ./k6/collections/run-collections.sh 100000 100 before-index
# 환경 변수(모두 선택):
#   BASE_URL(http://localhost:8080) DB_USERNAME(postgres) DB_NAME(allblue)
#   SEED_DAYS(30, 시드를 퍼뜨릴 최근 일수) PAGE_SIZE(20) DEEP_PAGES(100)
#   SKIP_SEED(1이면 시드와 정리를 모두 생략) KEEP_DATA(1이면 측정 후 정리를 생략)
#
# 필요한 것: k6(v0.49 이상), 실행 중인 서버, docker compose의 allblue-postgres 컨테이너
# 주의: 시드 전과 측정 후에 로컬 DB의 collections를 비운다.

set -euo pipefail

# backend/allblue 에서 실행한다.
cd "$(dirname "$0")/../.."

DIR="k6/collections"
COUNT="${1:-10000}"
ITERATIONS="${2:-100}"
LABEL="${3:-}"

BASE_URL="${BASE_URL:-http://localhost:8080}"
DB_USERNAME="${DB_USERNAME:-postgres}"
DB_NAME="${DB_NAME:-allblue}"
SEED_DAYS="${SEED_DAYS:-30}"
PAGE_SIZE="${PAGE_SIZE:-20}"
DEEP_PAGES="${DEEP_PAGES:-100}"
SEEDED=0

command -v k6 >/dev/null 2>&1 || { echo "k6가 필요합니다. README.md의 '부하 테스트 (k6)' 설치 절을 참고하세요." >&2; exit 1; }

# 서버가 떠 있지 않으면 시드(TRUNCATE)로 기존 데이터를 지우기 전에 멈춘다.
if ! curl -fsS -o /dev/null "$BASE_URL/api/collections/summary"; then
	echo "서버에 연결할 수 없습니다: $BASE_URL. 서버를 먼저 실행하세요. (데이터는 건드리지 않았습니다)" >&2
	exit 1
fi

psql_exec() {
	docker exec -i allblue-postgres psql -U "$DB_USERNAME" -d "$DB_NAME" -v ON_ERROR_STOP=1 "$@"
}

# 측정이 끝나거나 중간에 실패·중단(Ctrl+C)돼도 시드한 데이터를 정리한다.
cleanup() {
	if [[ "$SEEDED" == "1" && "${KEEP_DATA:-0}" != "1" ]]; then
		echo "Cleaning up seeded collections..."
		echo "TRUNCATE collections RESTART IDENTITY;" | psql_exec -q -f - \
			|| echo "정리에 실패했습니다. collections를 직접 비워 주세요." >&2
	fi
}
trap cleanup EXIT

if [[ "${SKIP_SEED:-0}" != "1" ]]; then
	command -v docker >/dev/null 2>&1 || { echo "시드 데이터를 넣으려면 docker가 필요합니다." >&2; exit 1; }
	echo "Seeding $COUNT collections over the last $SEED_DAYS days..."
	SEEDED=1
	psql_exec -v count="$COUNT" -v days="$SEED_DAYS" -f - < "$DIR/seed-collections.sql"
fi

mkdir -p "$DIR/results"
RUN_NAME="collections-${COUNT}rows-$(date +%Y%m%d-%H%M%S)${LABEL:+-$LABEL}"
echo "Running k6 (report: $DIR/results/$RUN_NAME.{html,json})"

# HTML 리포트는 k6 내장 웹 대시보드의 내보내기를 쓴다. 포트를 열 필요가 없어서 서버는 끈다(-1).
# 수집 간격이 기본 10초면 20초보다 짧은 측정은 리포트가 생략되므로 1초로 줄인다.
set +e
K6_WEB_DASHBOARD=true \
K6_WEB_DASHBOARD_PORT=-1 \
K6_WEB_DASHBOARD_PERIOD=1s \
K6_WEB_DASHBOARD_EXPORT="$DIR/results/$RUN_NAME.html" \
k6 run \
	-e BASE_URL="$BASE_URL" \
	-e ITERATIONS="$ITERATIONS" \
	-e PAGE_SIZE="$PAGE_SIZE" \
	-e DEEP_PAGES="$DEEP_PAGES" \
	-e SEED_COUNT="$COUNT" \
	-e RESULT_FILE="$DIR/results/$RUN_NAME.json" \
	"$DIR/collections.js"
STATUS=$?
set -e

echo "Saved: $DIR/results/$RUN_NAME.html, $DIR/results/$RUN_NAME.json"
exit "$STATUS"
