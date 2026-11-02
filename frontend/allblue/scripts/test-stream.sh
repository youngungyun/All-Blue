#!/usr/bin/env bash
# 로컬 개발용: 로봇 카메라 대신 테스트 영상을 MediaMTX의 robot-cam 경로로 송출한다. (Mac/Linux)
# 대시보드 카메라 카드(WHEP)가 이 영상을 받아 재생한다.
#
# 영상 왼쪽 위에 송출 시각(초 단위)과 프레임 번호를 그린다. 화면 시계와 비교해 지연을 대략 볼 수 있다.
#
# 사용법: ./scripts/test-stream.sh [영상 파일]      (종료: Ctrl+C)
#   영상 파일  주면 그 파일을 무한 반복 송출한다 (기본: ffmpeg 테스트 패턴)
# 환경 변수(모두 선택):
#   RTSP_URL(rtsp://127.0.0.1:8554/robot-cam)  SIZE(1280x720)  FPS(30)  BITRATE(2M)
#
# 사전 준비: ffmpeg, 로컬 MediaMTX(backend/allblue에서 docker compose up -d)
# 송출이 끊기면(MediaMTX 재시작 등) 3초 뒤 다시 송출한다.
# 송출을 멈추면 대시보드는 2초 뒤 "영상 정지", 10초 뒤 연결 실패로 바뀐다.

set -euo pipefail

# Windows에서 localhost가 IPv6(::1)로 먼저 해석되면 컨테이너 포트(IPv4)에 붙지 못하고 멈춘다.
RTSP_URL="${RTSP_URL:-rtsp://127.0.0.1:8554/robot-cam}"
SIZE="${SIZE:-1280x720}"
FPS="${FPS:-30}"
BITRATE="${BITRATE:-2M}"
RECONNECT_SECONDS=3
INPUT_FILE=""

for arg in "$@"; do
  case "$arg" in
    -h | --help)
      sed -n '2,14p' "$0"
      exit 0
      ;;
    -*)
      echo "알 수 없는 옵션입니다: $arg (사용법: $0 [영상 파일])" >&2
      exit 1
      ;;
    *) INPUT_FILE="$arg" ;;
  esac
done

command -v ffmpeg >/dev/null 2>&1 || { echo "ffmpeg가 필요합니다." >&2; exit 1; }
if [[ -n "$INPUT_FILE" && ! -f "$INPUT_FILE" ]]; then
  echo "영상 파일이 없습니다: $INPUT_FILE" >&2
  exit 1
fi

# drawtext는 fontconfig 설정이 없으면 죽으므로 글꼴 파일을 직접 넘긴다. 못 찾으면 글자 없이 송출한다.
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

if [[ -n "$INPUT_FILE" ]]; then
  INPUT=(-stream_loop -1 -i "$INPUT_FILE")
else
  INPUT=(-f lavfi -i "testsrc2=size=$SIZE:rate=$FPS")
fi

FILTER="scale=$SIZE,fps=$FPS"
if [[ -n "$FONT" ]]; then
  # Windows 경로(C:/...)는 필터 문법에서 ':'를 이스케이프해야 한다.
  font_path="$FONT"
  if [[ "$font_path" == /c/* ]]; then
    font_path="C\\:/${font_path#/c/}"
  fi
  FILTER+=",drawtext=fontfile='$font_path':text='%{localtime\\:%T}  frame %{n}'"
  FILTER+=":x=24:y=24:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=8"
else
  echo "글꼴 파일을 찾지 못해 시각 표시 없이 송출합니다." >&2
fi

# 브라우저 WebRTC가 바로 디코딩하도록 H.264 baseline, B프레임 없음, 1초마다 키프레임으로 보낸다.
trap 'echo; echo "Stopped." >&2; exit 0' INT TERM
while true; do
  echo "Publishing to $RTSP_URL ($SIZE, ${FPS}fps, $BITRATE) ..." >&2
  ffmpeg -hide_banner -loglevel warning -stats -re "${INPUT[@]}" -an \
    -vf "$FILTER" \
    -c:v libx264 -preset veryfast -tune zerolatency -profile:v baseline -bf 0 \
    -g "$FPS" -b:v "$BITRATE" -pix_fmt yuv420p \
    -f rtsp -rtsp_transport tcp "$RTSP_URL" \
    || true
  echo "Publishing stopped. Retrying in ${RECONNECT_SECONDS}s ... (Ctrl+C to stop)" >&2
  sleep "$RECONNECT_SECONDS"
done
