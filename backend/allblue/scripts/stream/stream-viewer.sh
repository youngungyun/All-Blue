#!/usr/bin/env bash
# 로컬 개발용: SSE(/api/stream)에 연결해 받은 이벤트를 한 줄씩 보기 쉽게 출력한다. (Mac/Linux)
# 데이터를 보내거나 저장하지 않고 받기만 한다.
#
# 출력 예
#   [connected] retry=3000ms
#   09:35:00.500  state        depth_m=2.35  rc=forward  q=(0.9987, 0.0123, -0.0241, 0.0432)
#   09:35:01.000  connection   disconnected
#   09:35:05.000  collection   #1523 sea_urchin depth_m=2.35 event_id=b7f1c2e0-...
#   09:35:06.000  ping                                   (--ping일 때만)
# 맨 앞 시각은 이벤트 안의 시각(ts, changed_at, collected_at, server_time)이다.
#
# 사용법: ./stream-viewer.sh [--ping]      (종료: Ctrl+C)
#   --ping  2초마다 오는 ping도 출력한다 (기본: 숨김)
# 환경 변수(모두 선택):
#   BASE_URL(http://localhost:8080)  NO_COLOR(값이 있으면 색 없이 출력)
#
# 연결이 끊기면 브라우저처럼 3초 뒤 다시 연결한다.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8080}"
RECONNECT_SECONDS=3
SHOW_PING=0

for arg in "$@"; do
	case "$arg" in
		--ping) SHOW_PING=1 ;;
		-h | --help)
			sed -n '2,18p' "$0"
			exit 0
			;;
		*)
			echo "알 수 없는 옵션입니다: $arg (사용법: $0 [--ping])" >&2
			exit 1
			;;
	esac
done

command -v curl >/dev/null 2>&1 || { echo "curl이 필요합니다." >&2; exit 1; }

# 터미널에 출력할 때만 색을 쓴다.
COLOR=0
if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
	COLOR=1
fi

# SSE 텍스트를 이벤트 단위로 모아 한 줄로 바꾼다.
# 데이터 JSON은 키가 겹치지 않는 평평한 구조라서 jq 없이 키 이름으로 값을 꺼낸다.
# shellcheck disable=SC2016
FORMAT='
function field(json, key,    re, value) {
	re = "\"" key "\":(\"[^\"]*\"|[^,}]*)"
	if (!match(json, re)) {
		return ""
	}
	value = substr(json, RSTART + length(key) + 3, RLENGTH - length(key) - 3)
	gsub(/"/, "", value)
	return value
}
# 2026-10-19T09:35:00.500+09:00 -> 09:35:00.500
function clock(iso) {
	return substr(iso, 12, 12)
}
function paint(code, text) {
	return color ? "\033[" code "m" text "\033[0m" : text
}
function label(name, code) {
	return paint(code, sprintf("%-12s", name))
}
function show(name, data,    q, state, code) {
	if (name == "ping") {
		if (!show_ping) {
			return
		}
		printf "%s  %s\n", clock(field(data, "server_time")), label("ping", "2")
	} else if (name == "state") {
		q = field(data, "w") == "" ? "null" \
			: "(" field(data, "w") ", " field(data, "x") ", " field(data, "y") ", " field(data, "z") ")"
		printf "%s  %s depth_m=%s  rc=%s  q=%s\n", clock(field(data, "ts")), label("state", "36"),
			field(data, "depth_m"), field(data, "rc"), q
	} else if (name == "connection") {
		state = field(data, "state")
		code = state == "normal" ? "32" : state == "delayed" ? "33" : state == "disconnected" ? "31" : "2"
		printf "%s  %s %s\n", clock(field(data, "changed_at")), label("connection", "1"), paint(code, state)
	} else if (name == "collection") {
		printf "%s  %s #%s %s depth_m=%s event_id=%s\n", clock(field(data, "collected_at")),
			label("collection", "35"), field(data, "id"), field(data, "species"), field(data, "depth_m"),
			field(data, "event_id")
	} else {
		printf "%-12s  %s %s\n", "", label(name, "2"), data
	}
	fflush()
}
/^retry:/ {
	printf "%s retry=%sms\n", paint("32", "[connected]"), substr($0, 7)
	fflush()
	next
}
/^event:/ { event = substr($0, 7); next }
/^data:/ { data = substr($0, 6); next }
/^$/ {
	if (event != "") {
		show(event, data)
	}
	event = ""
	data = ""
}
'

while true; do
	echo "Connecting to $BASE_URL/api/stream ..." >&2
	# -N: 받은 즉시 넘긴다(버퍼링 끔). -f: HTTP 오류 응답이면 실패로 끝낸다.
	curl -sfN -H 'Accept: text/event-stream' "$BASE_URL/api/stream" \
		| awk -v show_ping="$SHOW_PING" -v color="$COLOR" "$FORMAT" \
		|| true
	echo "Disconnected. Reconnecting in ${RECONNECT_SECONDS}s ... (Ctrl+C to stop)" >&2
	sleep "$RECONNECT_SECONDS"
done
