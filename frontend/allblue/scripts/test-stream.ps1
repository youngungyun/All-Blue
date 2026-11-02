# 로컬 개발용: 로봇 카메라 대신 테스트 영상을 MediaMTX의 robot-cam 경로로 송출한다. (Windows PowerShell)
# 대시보드 카메라 카드(WHEP)가 이 영상을 받아 재생한다.
#
# 영상 왼쪽 위에 송출 시각(초 단위)과 프레임 번호를 그린다. 화면 시계와 비교해 지연을 대략 볼 수 있다.
#
# 사용법: .\scripts\test-stream.ps1 [-File <영상 파일>]      (종료: Ctrl+C)
#   -File  주면 그 파일을 무한 반복 송출한다 (기본: ffmpeg 테스트 패턴)
# 환경 변수(모두 선택):
#   RTSP_URL(rtsp://127.0.0.1:8554/robot-cam)  SIZE(1280x720)  FPS(30)  BITRATE(2M)
#
# 사전 준비: ffmpeg, 로컬 MediaMTX(backend/allblue에서 docker compose up -d)
# 송출이 끊기면(MediaMTX 재시작 등) 3초 뒤 다시 송출한다.
# 송출을 멈추면 대시보드는 2초 뒤 "영상 정지", 10초 뒤 연결 실패로 바뀐다.

param(
  [string]$File
)

$ErrorActionPreference = 'Stop'

function Get-Setting([string]$Name, [string]$Default) {
  $value = [Environment]::GetEnvironmentVariable($Name)
  if ([string]::IsNullOrEmpty($value)) { $Default } else { $value }
}

# localhost는 IPv6(::1)로 먼저 해석되어 컨테이너 포트(IPv4)에 붙지 못하고 멈춘다.
$rtspUrl = Get-Setting 'RTSP_URL' 'rtsp://127.0.0.1:8554/robot-cam'
$size = Get-Setting 'SIZE' '1280x720'
$fps = Get-Setting 'FPS' '30'
$bitrate = Get-Setting 'BITRATE' '2M'
$reconnectSeconds = 3

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Write-Error 'ffmpeg가 필요합니다. (예: winget install Gyan.FFmpeg)'
}
if ($File -and -not (Test-Path -LiteralPath $File -PathType Leaf)) {
  Write-Error "영상 파일이 없습니다: $File"
}

$inputArgs = if ($File) {
  @('-stream_loop', '-1', '-i', $File)
} else {
  @('-f', 'lavfi', '-i', "testsrc2=size=${size}:rate=$fps")
}

# drawtext는 fontconfig 설정이 없으면 죽으므로 글꼴 파일을 직접 넘긴다. 못 찾으면 글자 없이 송출한다.
$filter = "scale=$size,fps=$fps"
$font = Join-Path $env:WINDIR 'Fonts\consola.ttf'
if (Test-Path -LiteralPath $font) {
  # 필터 문법에서 ':'는 이스케이프하고 경로 구분자는 '/'로 쓴다.
  $fontPath = ($font -replace '\\', '/') -replace ':', '\:'
  $filter += ",drawtext=fontfile='$fontPath':text='%{localtime\:%T}  frame %{n}'"
  $filter += ':x=24:y=24:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=8'
} else {
  Write-Host '글꼴 파일을 찾지 못해 시각 표시 없이 송출합니다.' -ForegroundColor DarkGray
}

# 브라우저 WebRTC가 바로 디코딩하도록 H.264 baseline, B프레임 없음, 1초마다 키프레임으로 보낸다.
$ffmpegArgs = @('-hide_banner', '-loglevel', 'warning', '-stats', '-re') + $inputArgs + @(
  '-an', '-vf', $filter,
  '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-profile:v', 'baseline', '-bf', '0',
  '-g', $fps, '-b:v', $bitrate, '-pix_fmt', 'yuv420p',
  '-f', 'rtsp', '-rtsp_transport', 'tcp', $rtspUrl
)

while ($true) {
  Write-Host "Publishing to $rtspUrl ($size, ${fps}fps, $bitrate) ..."
  & ffmpeg @ffmpegArgs
  Write-Host "Publishing stopped. Retrying in ${reconnectSeconds}s ... (Ctrl+C to stop)"
  Start-Sleep -Seconds $reconnectSeconds
}
