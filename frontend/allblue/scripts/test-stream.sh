#!/usr/bin/env bash
# 로컬 개발용: 로봇 카메라 대신 테스트 영상을 MediaMTX에 송출한다.
# 전방 카메라(robot-front)와 하단 카메라(robot-bottom) 두 경로로 동시에 보낸다.
# 대시보드 카메라 카드(WHEP)가 이 영상을 받아 재생한다. 영상 왼쪽 위에 FRONT / BOTTOM이 찍혀 두 카메라를 구분할 수 있다.
#
# 사용법:
#   ./scripts/test-stream.sh [전방 영상 파일] [하단 영상 파일]
#   영상 파일을 하나만 주면 두 카메라가 같은 파일을 보낸다.
#
# 테스트 패턴:
#   PATTERN=testsrc2     기본 테스트 패턴
#   PATTERN=testsrc      컬러 테스트 패턴
#   PATTERN=smptebars    방송용 컬러 바
#   PATTERN=smptehdbars  HD 컬러 바
#   PATTERN=black        검은 화면
#   PATTERN=white        흰 화면
#   PATTERN=red          빨간 화면
#   PATTERN=green        초록 화면
#   PATTERN=blue         파란 화면
#   PATTERN=gray         회색 화면
#   PATTERN=mandelbrot   프랙털 패턴
#
# 환경 변수:
#   FRONT_RTSP_URL   기본값: rtsp://127.0.0.1:8554/robot-front
#   BOTTOM_RTSP_URL  기본값: rtsp://127.0.0.1:8554/robot-bottom
#   SIZE             기본값: 1280x720
#   FPS              기본값: 30
#   BITRATE          기본값: 2M
#   PATTERN          기본값: testsrc2
#
# 예시:
#   ./scripts/test-stream.sh
#   PATTERN=smptebars ./scripts/test-stream.sh
#   PATTERN=black SIZE=1920x1080 ./scripts/test-stream.sh
#   ./scripts/test-stream.sh ./sample.mp4
#   ./scripts/test-stream.sh ./front.mp4 ./bottom.mp4
#
# 영상 파일을 지정하면 PATTERN보다 영상 파일이 우선한다.
# 송출이 끊기면 3초 뒤 카메라별로 재접속한다.

set -euo pipefail

FRONT_RTSP_URL="${FRONT_RTSP_URL:-rtsp://127.0.0.1:8554/robot-front}"
BOTTOM_RTSP_URL="${BOTTOM_RTSP_URL:-rtsp://127.0.0.1:8554/robot-bottom}"
SIZE="${SIZE:-1280x720}"
FPS="${FPS:-30}"
BITRATE="${BITRATE:-2M}"
PATTERN="${PATTERN:-testsrc2}"
RECONNECT_SECONDS=3
FRONT_FILE=""
BOTTOM_FILE=""

usage() {
  cat <<EOF
사용법: $0 [전방 영상 파일] [하단 영상 파일]
        영상 파일을 하나만 주면 두 카메라가 같은 파일을 보냅니다.

환경 변수:
  PATTERN=testsrc2|testsrc|smptebars|smptehdbars
          |black|white|red|green|blue|gray|mandelbrot
  SIZE=1280x720
  FPS=30
  BITRATE=2M
  FRONT_RTSP_URL=rtsp://127.0.0.1:8554/robot-front
  BOTTOM_RTSP_URL=rtsp://127.0.0.1:8554/robot-bottom

예시:
  $0
  PATTERN=smptebars $0
  PATTERN=black $0
  PATTERN=blue SIZE=1920x1080 $0
  $0 ./sample.mp4
  $0 ./front.mp4 ./bottom.mp4

종료: Ctrl+C
EOF
}

for arg in "$@"; do
  case "$arg" in
    -h|--help)
      usage
      exit 0
      ;;
    -*)
      echo "알 수 없는 옵션입니다: $arg" >&2
      usage >&2
      exit 1
      ;;
    *)
      if [[ -z "$FRONT_FILE" ]]; then
        FRONT_FILE="$arg"
      elif [[ -z "$BOTTOM_FILE" ]]; then
        BOTTOM_FILE="$arg"
      else
        echo "영상 파일은 최대 2개(전방, 하단)까지 지정할 수 있습니다: $arg" >&2
        usage >&2
        exit 1
      fi
      ;;
  esac
done

# 하단 파일을 주지 않으면 전방과 같은 파일을 쓴다.
if [[ -n "$FRONT_FILE" && -z "$BOTTOM_FILE" ]]; then
  BOTTOM_FILE="$FRONT_FILE"
fi

command -v ffmpeg >/dev/null 2>&1 || {
  echo "ffmpeg가 필요합니다." >&2
  exit 1
}

for file in "$FRONT_FILE" "$BOTTOM_FILE"; do
  if [[ -n "$file" && ! -f "$file" ]]; then
    echo "영상 파일이 없습니다: $file" >&2
    exit 1
  fi
done

# drawtext에 사용할 글꼴을 찾는다.
FONT=""
for candidate in \
  /System/Library/Fonts/Menlo.ttc \
  /usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf \
  /usr/share/fonts/TTF/DejaVuSansMono.ttf \
  /c/Windows/Fonts/consola.ttf; do
  if [[ -f "$candidate" ]]; then
    FONT="$candidate"
    break
  fi
done

# PATTERN에 따라 테스트 영상 소스를 정한다. 영상 파일을 쓰면 쓰지 않는다.
SOURCE=""
if [[ -z "$FRONT_FILE" ]]; then
  case "$PATTERN" in
    testsrc|testsrc2|smptebars|smptehdbars)
      SOURCE="${PATTERN}=size=${SIZE}:rate=${FPS}"
      ;;
    black|white|red|green|blue|gray)
      SOURCE="color=c=${PATTERN}:size=${SIZE}:rate=${FPS}"
      ;;
    mandelbrot)
      SOURCE="mandelbrot=size=${SIZE}:rate=${FPS}"
      ;;
    *)
      echo "지원하지 않는 PATTERN: $PATTERN" >&2
      echo "사용 가능: testsrc, testsrc2, smptebars, smptehdbars," >&2
      echo "           black, white, red, green, blue, gray, mandelbrot" >&2
      exit 1
      ;;
  esac
  echo "Pattern: $PATTERN" >&2
else
  echo "Input: video file (front=$FRONT_FILE, bottom=$BOTTOM_FILE)" >&2
fi

# 카메라 이름표(FRONT, BOTTOM)가 들어간 출력 필터를 만든다.
build_filter() {
  local label="$1"
  local filter="scale=${SIZE},fps=${FPS}"

  if [[ -n "$FONT" ]]; then
    local font_path="$FONT"

    # Windows 경로를 FFmpeg 필터 문법에 맞게 처리한다.
    if [[ "$font_path" == /c/* ]]; then
      font_path="C\\:/${font_path#/c/}"
    fi

    filter+=",drawtext=fontfile='${font_path}':text='${label}  %{localtime\:%T}  frame %{n}'"
    filter+=":x=24:y=24:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=8"
  fi

  printf '%s' "$filter"
}

# 카메라 하나를 송출한다. 끊기면 RECONNECT_SECONDS 뒤 다시 붙는다.
# $1 이름표(FRONT/BOTTOM), $2 RTSP 주소, $3 영상 파일(없으면 빈 문자열)
publish() {
  local label="$1" url="$2" file="$3"
  local input filter
  filter="$(build_filter "$label")"

  if [[ -n "$file" ]]; then
    # 실제 영상 파일을 무한 반복한다.
    input=(-stream_loop -1 -i "$file")
  else
    input=(-f lavfi -i "$SOURCE")
  fi

  while true; do
    echo "[$label] Publishing to $url (${SIZE}, ${FPS}fps, ${BITRATE}) ..." >&2

    # WebRTC 호환 H.264 설정: B프레임 없이 1초마다 키프레임을 만든다.
    # 두 송출의 진행 표시가 섞이지 않도록 -stats는 켜지 않는다.
    ffmpeg -hide_banner -loglevel warning -nostats -re \
      "${input[@]}" \
      -an \
      -vf "$filter" \
      -c:v libx264 -preset veryfast -tune zerolatency \
      -profile:v baseline -bf 0 -g "$FPS" \
      -b:v "$BITRATE" -pix_fmt yuv420p \
      -f rtsp -rtsp_transport tcp "$url" \
      || echo "[$label] FFmpeg exited with code $?." >&2

    echo "[$label] Publishing stopped. Retrying in ${RECONNECT_SECONDS}s ... (Ctrl+C to stop)" >&2
    sleep "$RECONNECT_SECONDS"
  done
}

# Ctrl+C나 종료 시 두 송출 프로세스를 함께 정리한다.
PIDS=()
cleanup() {
  trap - INT TERM EXIT
  # 빈 배열을 set -u에서 펼치면 macOS 기본 bash(3.2)가 오류를 내므로 `+` 형태로 쓴다.
  for pid in ${PIDS[@]+"${PIDS[@]}"}; do
    # 재접속 루프(서브셸)가 다시 ffmpeg를 띄우지 못하게 먼저 끝내고, 그 아래 ffmpeg도 끝낸다.
    kill "$pid" 2>/dev/null || true
    pkill -P "$pid" 2>/dev/null || true
  done
}
trap cleanup INT TERM EXIT

publish FRONT "$FRONT_RTSP_URL" "$FRONT_FILE" &
PIDS+=($!)
publish BOTTOM "$BOTTOM_RTSP_URL" "$BOTTOM_FILE" &
PIDS+=($!)

wait
