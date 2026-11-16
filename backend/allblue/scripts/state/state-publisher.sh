#!/usr/bin/env bash
# 로컬 개발용: robot/state 토픽에 임의의 로봇 상태를 무한히 발행한다. (Mac/Linux)
#
# 페이로드
#   - ts: 발행 시각(에포크 밀리초)
#   - depth_m: 1.000~20.000 m 안에서 매번 ±0.05 m씩 움직인다
#   - angle: roll·pitch·yaw(도, -180~180). 각속도(축별 ±45도/초)를 매번 조금씩 바꾸고 그만큼 현재 자세를 돌린다.
#        자세는 내부에서 쿼터니언으로 이어 돌리고 ZYX(yaw → pitch → roll) 각도로 바꿔 보낸다.
#        결국 모든 방향을 돌아 roll·yaw는 -180~180, pitch는 -90~90 전체를 오간다
#   - rc: 8개 명령 중 하나. 5번에 1번꼴로 바뀐다
#   - SENSOR_FAIL_PERCENT(%) 확률로 angle, depth_m을 각각 null로 보낸다(센서 이상)
#
# 사용법: ./state-publisher.sh      (종료: Ctrl+C)
# 환경 변수(모두 선택):
#   MQTT_HOST(localhost) MQTT_PORT(1883) MQTT_USERNAME(allblue) MQTT_PASSWORD(allblue)
#   MQTT_TOPIC(robot/state) PERIOD_SECONDS(0.5) SENSOR_FAIL_PERCENT(2)
#
# mosquitto_pub가 있으면 그것을, 없으면 로컬 Mosquitto 컨테이너(allblue-mosquitto)를 쓴다.

set -euo pipefail

HOST="${MQTT_HOST:-localhost}"
PORT="${MQTT_PORT:-1883}"
USERNAME="${MQTT_USERNAME:-allblue}"
PASSWORD="${MQTT_PASSWORD:-allblue}"
TOPIC="${MQTT_TOPIC:-robot/state}"
PERIOD_SECONDS="${PERIOD_SECONDS:-0.5}"
SENSOR_FAIL_PERCENT="${SENSOR_FAIL_PERCENT:-2}"
# 소수 초를 bash 정수 계산에 쓰도록 밀리초로 바꾼다.
PERIOD_MS="$(awk -v s="$PERIOD_SECONDS" 'BEGIN { printf "%d", s * 1000 }')"

RC_COMMANDS=(forward backward left right up down stop no_signal)
# 축별 최대 각속도(도/초)와 한 번에 바뀌는 각속도(도/초)
MAX_RATE=45
RATE_STEP=6
# 0.5초 주기면 10초에 한 번 로그를 찍는다.
LOG_EVERY=20

if command -v mosquitto_pub >/dev/null 2>&1; then
	PUB=(mosquitto_pub -h "$HOST" -p "$PORT" -u "$USERNAME" -P "$PASSWORD" -t "$TOPIC" -q 1 -l)
elif command -v docker >/dev/null 2>&1; then
	PUB=(docker exec -i allblue-mosquitto mosquitto_pub -h localhost -p 1883 -u "$USERNAME" -P "$PASSWORD" -t "$TOPIC" -q 1 -l)
else
	echo "mosquitto_pub 또는 docker가 필요합니다." >&2
	exit 1
fi

echo "Publishing robot states to '$TOPIC' every ${PERIOD_SECONDS}s. Ctrl+C to stop." >&2

# macOS의 date는 %N을 지원하지 않아 perl(기본 설치)을 쓴다.
epoch_ms() {
	perl -MTime::HiRes=time -e 'printf "%d", time * 1000' 2>/dev/null || echo "$(date +%s)000"
}

# 자세를 한 주기만큼 돌린다. 입력: 쿼터니언 4개, 각속도 3개(도/초), 난수 시드.
# 출력: 새 쿼터니언 4개, 새 각속도 3개, roll·pitch·yaw(도) 3개(한 줄).
# 줄바꿈으로 끝내야 한다. 없으면 read가 실패 코드를 돌려 set -e에 걸린다.
# 각속도를 조금씩 바꾸고, 그만큼 돈 회전(dq)을 현재 자세에 곱한 뒤(로봇 기준 회전) 길이를 1로 맞춘다.
# bash는 실수와 삼각함수가 없어 awk로 계산한다.
attitude_step() {
	awk -v qw="$1" -v qx="$2" -v qy="$3" -v qz="$4" -v rx="$5" -v ry="$6" -v rz="$7" -v seed="$8" \
		-v dt="$PERIOD_SECONDS" -v max="$MAX_RATE" -v step="$RATE_STEP" '
	function clamp(v) { return v > max ? max : (v < -max ? -max : v) }
	function deg(r) { return r * 180 / 3.14159265358979 }
	BEGIN {
		srand(seed)
		rx = clamp(rx + (rand() * 2 - 1) * step)
		ry = clamp(ry + (rand() * 2 - 1) * step)
		rz = clamp(rz + (rand() * 2 - 1) * step)
		rate = sqrt(rx * rx + ry * ry + rz * rz)
		if (rate > 0) {
			half = rate * dt * 3.14159265358979 / 360
			s = sin(half) / rate
			dw = cos(half); dx = rx * s; dy = ry * s; dz = rz * s
			nw = qw * dw - qx * dx - qy * dy - qz * dz
			nx = qw * dx + qx * dw + qy * dz - qz * dy
			ny = qw * dy - qx * dz + qy * dw + qz * dx
			nz = qw * dz + qx * dy - qy * dx + qz * dw
			norm = sqrt(nw * nw + nx * nx + ny * ny + nz * nz)
			qw = nw / norm; qx = nx / norm; qy = ny / norm; qz = nz / norm
		}
		# ZYX(yaw → pitch → roll) 각도로 바꾼다. awk에는 asin이 없어 atan2로 구한다.
		roll = atan2(2 * (qw * qx + qy * qz), 1 - 2 * (qx * qx + qy * qy))
		sp = 2 * (qw * qy - qz * qx)
		if (sp > 1) sp = 1
		if (sp < -1) sp = -1
		pitch = atan2(sp, sqrt(1 - sp * sp))
		yaw = atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz))
		printf "%.6f %.6f %.6f %.6f %.3f %.3f %.3f %.2f %.2f %.2f\n", qw, qx, qy, qz, rx, ry, rz, deg(roll), deg(pitch), deg(yaw)
	}'
}

sensor_failed() {
	(( RANDOM % 100 < SENSOR_FAIL_PERCENT ))
}

# 메시지 한 줄 = 로봇 상태 하나. 발행 로그는 stderr로 보내 파이프와 섞이지 않게 한다.
loop() {
	local count=0 depth_milli=5000 rc=stop depth angle now_ms remaining_ms
	# 현재 자세(단위 쿼터니언)와 로봇 기준 각속도(도/초)
	local qw=1 qx=0 qy=0 qz=0 rx=0 ry=0 rz=0 roll=0 pitch=0 yaw=0
	local next_ms
	next_ms="$(epoch_ms)"
	while true; do
		count=$((count + 1))

		depth_milli=$((depth_milli + RANDOM % 101 - 50))
		if (( depth_milli < 1000 )); then depth_milli=1000; fi
		if (( depth_milli > 20000 )); then depth_milli=20000; fi
		read -r qw qx qy qz rx ry rz roll pitch yaw < <(attitude_step "$qw" "$qx" "$qy" "$qz" "$rx" "$ry" "$rz" "$RANDOM$RANDOM")
		if (( RANDOM % 5 == 0 )); then
			rc="${RC_COMMANDS[RANDOM % ${#RC_COMMANDS[@]}]}"
		fi

		if sensor_failed; then
			depth=null
		else
			depth="$(printf '%d.%03d' $((depth_milli / 1000)) $((depth_milli % 1000)))"
		fi
		if sensor_failed; then
			angle=null
		else
			angle="$(printf '{"roll":%s,"pitch":%s,"yaw":%s}' "$roll" "$pitch" "$yaw")"
		fi

		printf '{"ts":%s,"depth_m":%s,"angle":%s,"rc":"%s"}\n' "$(epoch_ms)" "$depth" "$angle" "$rc"
		if (( count % LOG_EVERY == 1 )); then
			printf '[%s] sent #%d, depth_m=%s, angle=(%s, %s, %s), rc=%s\n' \
				"$(date '+%Y-%m-%d %H:%M:%S')" "$count" "$depth" "$roll" "$pitch" "$yaw" "$rc" >&2
		fi

		# 메시지를 만드는 시간(perl, awk 실행)이 주기에 더해지지 않도록 다음 발행 예정 시각까지만 쉰다.
		next_ms=$((next_ms + PERIOD_MS))
		now_ms="$(epoch_ms)"
		remaining_ms=$((next_ms - now_ms))
		if (( remaining_ms > 0 )); then
			sleep "$(awk -v ms="$remaining_ms" 'BEGIN { printf "%.3f", ms / 1000 }')"
		elif (( remaining_ms < -PERIOD_MS )); then
			# 한 주기 넘게 밀렸으면(절전 등) 몰아서 보내지 않고 지금부터 다시 센다.
			next_ms="$now_ms"
		fi
	done
}

loop | "${PUB[@]}"
