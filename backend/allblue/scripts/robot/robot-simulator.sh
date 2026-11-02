#!/usr/bin/env bash
# 로컬 개발용: 로봇 대신 heartbeat, 로봇 상태, 수거 이벤트 발행기를 한꺼번에 실행한다. (Mac/Linux)
#
# 실행하는 발행기 (각각의 페이로드와 주기는 해당 스크립트 참고)
#   - heartbeat : scripts/heartbeat/heartbeat-publisher.sh   (robot/heartbeat, 기본 1초)
#   - state     : scripts/state/state-publisher.sh           (robot/state, 0.5초)
#   - collection: scripts/collection/collection-publisher.sh (robot/collection, 30초)
# 로그는 줄마다 [heartbeat], [state], [collection]을 붙여 섞여도 구분되게 출력한다.
#
# 사용법: ./robot-simulator.sh      (종료: Ctrl+C, 모든 발행기가 함께 멈춘다)
# 환경 변수(모두 선택):
#   HEARTBEAT(1) STATE(1) COLLECTION(1)       0이면 그 발행기를 실행하지 않는다
#   HEARTBEAT_RANDOM_RATE(3)                   heartbeat의 임의 주기 확률(%)
#   STATE_PERIOD_SECONDS(0.5) STATE_SENSOR_FAIL_PERCENT(2)
#   COLLECTION_PERIOD_SECONDS(30)
#   MQTT_HOST, MQTT_PORT, MQTT_USERNAME, MQTT_PASSWORD 는 모든 발행기에 그대로 넘긴다
#
# 발행기마다 같은 이름의 환경 변수(MQTT_TOPIC, PERIOD_SECONDS)를 쓰므로, 여기서는 비우고
# 위의 발행기별 이름으로 따로 받는다. 토픽은 각 발행기의 기본값을 쓴다.

set -euo pipefail

SCRIPTS_DIR="$(cd "$(dirname "$0")/.." && pwd)"

HEARTBEAT="${HEARTBEAT:-1}"
STATE="${STATE:-1}"
COLLECTION="${COLLECTION:-1}"

if [[ "$HEARTBEAT" != "1" && "$STATE" != "1" && "$COLLECTION" != "1" ]]; then
	echo "실행할 발행기가 없습니다. HEARTBEAT, STATE, COLLECTION 중 하나는 1이어야 합니다." >&2
	exit 1
fi

# 발행기를 백그라운드로 실행하고 로그 줄마다 이름을 붙인다.
# 발행 로그는 stderr로 나오므로 stdout과 합쳐서 넘긴다. fflush로 줄마다 바로 내보낸다.
run() {
	local name="$1"
	shift
	"$@" 2>&1 | awk -v prefix="[$name] " '{ print prefix $0; fflush() }' &
}

# Ctrl+C나 종료 신호를 받으면 같은 프로세스 그룹의 발행기를 모두 멈춘다.
trap 'trap - INT TERM; kill 0' INT TERM

STARTED=()
if [[ "$HEARTBEAT" == "1" ]]; then
	run heartbeat env -u MQTT_TOPIC -u PERIOD_SECONDS \
		RANDOM_RATE="${HEARTBEAT_RANDOM_RATE:-3}" \
		bash "$SCRIPTS_DIR/heartbeat/heartbeat-publisher.sh"
	STARTED+=(heartbeat)
fi
if [[ "$STATE" == "1" ]]; then
	run state env -u MQTT_TOPIC \
		PERIOD_SECONDS="${STATE_PERIOD_SECONDS:-0.5}" \
		SENSOR_FAIL_PERCENT="${STATE_SENSOR_FAIL_PERCENT:-2}" \
		bash "$SCRIPTS_DIR/state/state-publisher.sh"
	STARTED+=(state)
fi
if [[ "$COLLECTION" == "1" ]]; then
	run collection env -u MQTT_TOPIC \
		PERIOD_SECONDS="${COLLECTION_PERIOD_SECONDS:-30}" \
		bash "$SCRIPTS_DIR/collection/collection-publisher.sh"
	STARTED+=(collection)
fi

echo "Robot simulator started: ${STARTED[*]}. Ctrl+C to stop all." >&2

# 발행기가 모두 끝날 때까지(보통 Ctrl+C까지) 기다린다.
wait
