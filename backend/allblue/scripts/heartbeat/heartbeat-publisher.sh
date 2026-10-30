#!/usr/bin/env bash
# 로컬 개발용: robot/heartbeat 토픽에 heartbeat를 무한히 발행한다. (Mac/Linux)
#
# 발행 주기
#   - 기본 1초
#   - 매번 RANDOM_RATE(%) 확률로 0.4~8초 사이의 임의 주기를 쓴다. (DELAYED/DISCONNECTED 확인용)
#
# 사용법: ./heartbeat-publisher.sh      (종료: Ctrl+C)
# 환경 변수(모두 선택):
#   MQTT_HOST(localhost) MQTT_PORT(1883) MQTT_USERNAME(allblue) MQTT_PASSWORD(allblue)
#   MQTT_TOPIC(robot/heartbeat) RANDOM_RATE(20)
#
# mosquitto_pub가 있으면 그것을, 없으면 로컬 Mosquitto 컨테이너(allblue-mosquitto)를 쓴다.

set -euo pipefail

HOST="${MQTT_HOST:-localhost}"
PORT="${MQTT_PORT:-1883}"
USERNAME="${MQTT_USERNAME:-allblue}"
PASSWORD="${MQTT_PASSWORD:-allblue}"
TOPIC="${MQTT_TOPIC:-robot/heartbeat}"
RANDOM_RATE="${RANDOM_RATE:-20}"

DEFAULT_MS=1000
MIN_MS=400
MAX_MS=8000

if command -v mosquitto_pub >/dev/null 2>&1; then
	PUB=(mosquitto_pub -h "$HOST" -p "$PORT" -u "$USERNAME" -P "$PASSWORD" -t "$TOPIC" -q 1 -l)
elif command -v docker >/dev/null 2>&1; then
	PUB=(docker exec -i allblue-mosquitto mosquitto_pub -h localhost -p 1883 -u "$USERNAME" -P "$PASSWORD" -t "$TOPIC" -q 1 -l)
else
	echo "mosquitto_pub 또는 docker가 필요합니다." >&2
	exit 1
fi

echo "Publishing heartbeat to '$TOPIC' (random period rate: ${RANDOM_RATE}%). Ctrl+C to stop." >&2

# tc: 로봇 기준 에포크 밀리초. macOS의 date는 %N을 지원하지 않아 perl(기본 설치)을 쓴다.
epoch_ms() {
	perl -MTime::HiRes=time -e 'printf "%d", time * 1000' 2>/dev/null || echo "$(date +%s)000"
}

# 메시지 한 줄 = heartbeat 하나. 발행 로그는 stderr로 보내 파이프와 섞이지 않게 한다.
loop() {
	local count=0 period_ms
	while true; do
		count=$((count + 1))
		if ((RANDOM % 100 < RANDOM_RATE)); then
			period_ms=$((RANDOM % (MAX_MS - MIN_MS + 1) + MIN_MS))
		else
			period_ms=$DEFAULT_MS
		fi
		printf '{"tc":%s}\n' "$(epoch_ms)"
		printf '[%s] sent #%d, period=%d ms\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$count" "$period_ms" >&2
		sleep "$(awk -v ms="$period_ms" 'BEGIN { printf "%.3f", ms / 1000 }')"
	done
}

loop | "${PUB[@]}"
