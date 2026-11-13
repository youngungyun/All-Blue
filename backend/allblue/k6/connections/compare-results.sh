#!/usr/bin/env bash
# k6/connections/results/ 의 요약 JSON 두 개를 비교한다. (macOS, Linux)
#
# 사용법: ./k6/connections/compare-results.sh <이전.json> <이후.json>
# 인자를 생략하면 k6/connections/results/ 에서 가장 최근 결과 두 개를 (오래된 것 → 최신 순으로) 비교한다.
#
# 필요한 것: Node.js 18 이상 (비교 로직은 compare-results.mjs)

set -euo pipefail

cd "$(dirname "$0")/../.."

command -v node >/dev/null 2>&1 || { echo "Node.js 18 이상이 필요합니다." >&2; exit 1; }
if (( $(node -p 'process.versions.node.split(".")[0]') < 18 )); then
	echo "Node.js 18 이상이 필요합니다. 현재: $(node -v)" >&2
	exit 1
fi

if (( $# >= 2 )); then
	BEFORE="$1"
	AFTER="$2"
else
	# 파일명에 날짜-시각이 들어 있어 이름순 = 시간순이 아니다(시드 건수가 앞에 있음). 수정 시각으로 고른다.
	# macOS 기본 bash(3.2)에는 mapfile이 없어서 sed로 고른다.
	AFTER="$(ls -t k6/connections/results/*.json 2>/dev/null | sed -n '1p')"
	BEFORE="$(ls -t k6/connections/results/*.json 2>/dev/null | sed -n '2p')"
	if [[ -z "$AFTER" || -z "$BEFORE" ]]; then
		echo "비교할 결과가 k6/connections/results/ 에 2개 이상 필요합니다." >&2
		exit 1
	fi
fi

node k6/connections/compare-results.mjs "$BEFORE" "$AFTER"
