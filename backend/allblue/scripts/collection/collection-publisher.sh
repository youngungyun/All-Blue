#!/usr/bin/env bash
# 로컬 개발용: robot/collection 토픽에 임의의 수거 이벤트를 무한히 발행하고, 같은 event_id로 수거 이미지도 올린다. (Mac/Linux)
#
# 실제 로봇처럼 메타데이터(MQTT)와 이미지(HTTP)를 따로 보낸다. 백엔드는 둘 중 무엇이 먼저 와도 합친다.
#
# 페이로드
#   - event_id: 매번 새 UUID
#   - ts: 발행 시각(에포크 밀리초)
#   - species: "starfish" 또는 "sea_urchin" 중 임의
#   - depth_m: 1.000~20.000 사이 임의 값
# 이미지: images/{species}.jpg를 전면·하단 카메라 이미지로 같이 POST {API_BASE_URL}/api/robots/images 로 올린다
#         (multipart: event_id, front_image, bottom_image). 실패해도 발행은 계속한다. NO_IMAGE=1이면 올리지 않는다.
#
# 사용법: ./collection-publisher.sh      (종료: Ctrl+C)
# 환경 변수(모두 선택):
#   MQTT_HOST(localhost) MQTT_PORT(1883) MQTT_USERNAME(allblue) MQTT_PASSWORD(allblue)
#   MQTT_TOPIC(robot/collection) PERIOD_SECONDS(30) API_BASE_URL(http://localhost:8080) NO_IMAGE(0)
#
# mosquitto_pub가 있으면 그것을, 없으면 로컬 Mosquitto 컨테이너(allblue-mosquitto)를 쓴다.

set -euo pipefail

HOST="${MQTT_HOST:-localhost}"
PORT="${MQTT_PORT:-1883}"
USERNAME="${MQTT_USERNAME:-allblue}"
PASSWORD="${MQTT_PASSWORD:-allblue}"
TOPIC="${MQTT_TOPIC:-robot/collection}"
PERIOD_SECONDS="${PERIOD_SECONDS:-30}"
API_BASE_URL="${API_BASE_URL:-http://localhost:8080}"
API_BASE_URL="${API_BASE_URL%/}"
NO_IMAGE="${NO_IMAGE:-0}"
IMAGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/images"
if [[ "$NO_IMAGE" != 1 ]] && ! command -v curl >/dev/null 2>&1; then
	echo "curl이 없어 이미지는 올리지 않습니다." >&2
	NO_IMAGE=1
fi

SPECIES=(starfish sea_urchin)

if command -v mosquitto_pub >/dev/null 2>&1; then
	PUB=(mosquitto_pub -h "$HOST" -p "$PORT" -u "$USERNAME" -P "$PASSWORD" -t "$TOPIC" -q 1 -l)
elif command -v docker >/dev/null 2>&1; then
	PUB=(docker exec -i allblue-mosquitto mosquitto_pub -h localhost -p 1883 -u "$USERNAME" -P "$PASSWORD" -t "$TOPIC" -q 1 -l)
else
	echo "mosquitto_pub 또는 docker가 필요합니다." >&2
	exit 1
fi

echo "Publishing collection events to '$TOPIC' every ${PERIOD_SECONDS}s. Ctrl+C to stop." >&2

# macOS의 date는 %N을 지원하지 않아 perl(기본 설치)을 쓴다.
epoch_ms() {
	perl -MTime::HiRes=time -e 'printf "%d", time * 1000' 2>/dev/null || echo "$(date +%s)000"
}

# macOS는 uuidgen이 대문자를 내므로 소문자로 맞춘다.
new_uuid() {
	if command -v uuidgen >/dev/null 2>&1; then
		uuidgen | tr '[:upper:]' '[:lower:]'
	else
		cat /proc/sys/kernel/random/uuid
	fi
}

# 1000~20000을 뽑아 1.000~20.000 m로 쓴다.
random_depth() {
	local milli=$((RANDOM % 19001 + 1000))
	printf '%d.%03d' $((milli / 1000)) $((milli % 1000))
}

# 메시지 한 줄 = 수거 이벤트 하나. 발행 로그는 stderr로 보내 파이프와 섞이지 않게 한다.
loop() {
	local count=0 event_id species depth status
	while true; do
		count=$((count + 1))
		event_id="$(new_uuid)"
		species="${SPECIES[RANDOM % ${#SPECIES[@]}]}"
		depth="$(random_depth)"
		printf '{"event_id":"%s","ts":%s,"species":"%s","depth_m":%s}\n' \
			"$event_id" "$(epoch_ms)" "$species" "$depth"
		printf '[%s] sent #%d, event_id=%s, species=%s, depth_m=%s\n' \
			"$(date '+%Y-%m-%d %H:%M:%S')" "$count" "$event_id" "$species" "$depth" >&2
		if [[ "$NO_IMAGE" != 1 ]]; then
			# 결과는 변수로 받는다. 그냥 두면 출력이 파이프로 흘러 MQTT 메시지가 된다.
			status="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 \
				-F "event_id=$event_id" \
				-F "front_image=@$IMAGE_DIR/$species.jpg;type=image/jpeg" \
				-F "bottom_image=@$IMAGE_DIR/$species.jpg;type=image/jpeg" \
				"$API_BASE_URL/api/robots/images" || true)"
			if [[ "$status" == 200 ]]; then
				echo "  images uploaded (front, bottom: $species.jpg)" >&2
			else
				echo "  image upload failed (HTTP $status)" >&2
			fi
		fi
		sleep "$PERIOD_SECONDS"
	done
}

loop | "${PUB[@]}"
