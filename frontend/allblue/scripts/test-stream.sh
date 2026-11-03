#!/usr/bin/env bash
# 로컬 개발용: 로봇 카메라 대신 테스트 영상을 MediaMTX의 robot-cam 경로로 송출한다.
#
# 사용법:
#   ./scripts/test-stream.sh [영상 파일]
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
#   RTSP_URL   기본값: rtsp://127.0.0.1:8554/robot-cam
#   SIZE       기본값: 1280x720
#   FPS        기본값: 30
#   BITRATE    기본값: 2M
#   PATTERN    기본값: testsrc2
#
# 예시:
#   ./scripts/test-stream.sh
#   PATTERN=smptebars ./scripts/test-stream.sh
#   PATTERN=black SIZE=1920x1080 ./scripts/test-stream.sh
#   ./scripts/test-stream.sh ./sample.mp4
#
# 영상 파일을 지정하면 PATTERN보다 영상 파일이 우선한다.
# 송출이 끊기면 3초 뒤 재접속한다.

set -euo pipefail

RTSP_URL="${RTSP_URL:-rtsp://127.0.0.1:8554/robot-cam}"
SIZE="${SIZE:-1280x720}"
FPS="${FPS:-30}"
BITRATE="${BITRATE:-2M}"
PATTERN="${PATTERN:-testsrc2}"
RECONNECT_SECONDS=3
INPUT_FILE=""

usage() {
  cat <<EOF
사용법: $0 [영상 파일]

환경 변수:
  PATTERN=testsrc2|testsrc|smptebars|smptehdbars
          |black|white|red|green|blue|gray|mandelbrot
  SIZE=1280x720
  FPS=30
  BITRATE=2M
  RTSP_URL=rtsp://127.0.0.1:8554/robot-cam

예시:
  $0
  PATTERN=smptebars $0
  PATTERN=black $0
  PATTERN=blue SIZE=1920x1080 $0
  $0 ./sample.mp4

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
      INPUT_FILE="$arg"
      ;;
  esac
done

command -v ffmpeg >/dev/null 2>&1 || {
  echo "ffmpeg가 필요합니다." >&2
  exit 1
}

if [[ -n "$INPUT_FILE" && ! -f "$INPUT_FILE" ]]; then
  echo "영상 파일이 없습니다: $INPUT_FILE" >&2
  exit 1
fi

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

# 입력 소스 구성
if [[ -n "$INPUT_FILE" ]]; then
  # 실제 영상 파일을 무한 반복한다.
  INPUT=(-stream_loop -1 -i "$INPUT_FILE")
  echo "Input: video file ($INPUT_FILE)" >&2
else
  # PATTERN에 따라 테스트 영상 소스를 선택한다.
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

  INPUT=(-f lavfi -i "$SOURCE")
  echo "Pattern: $PATTERN" >&2
fi

# 출력 필터 구성
FILTER="scale=${SIZE},fps=${FPS}"

if [[ -n "$FONT" ]]; then
  font_path="$FONT"

  # Windows 경로를 FFmpeg 필터 문법에 맞게 처리한다.
  if [[ "$font_path" == /c/* ]]; then
    font_path="C\\:/${font