# 로컬 개발용: 로봇 카메라 대신 테스트 영상을 MediaMTX의 robot-cam 경로로 송출한다.
# 대시보드 카메라 카드(WHEP)가 이 영상을 받아 재생한다.
#
# 사용법:
#   .\scripts\test-stream.ps1 [-File <영상 파일>]
#
# 테스트 패턴 (PATTERN 환경 변수):
#   testsrc2     기본 테스트 패턴
#   testsrc      컬러 테스트 패턴
#   smptebars    방송용 컬러 바
#   smptehdbars  HD 컬러 바
#   black        검은 화면
#   white        흰 화면
#   red          빨간 화면
#   green        초록 화면
#   blue         파란 화면
#   gray         회색 화면
#   mandelbrot   프랙털 패턴
#
# 환경 변수:
#   RTSP_URL  기본값: rtsp://127.0.0.1:8554/robot-cam
#   SIZE      기본값: 1280x720
#   FPS       기본값: 30
#   BITRATE   기본값: 2M
#   PATTERN   기본값: testsrc2
#
# 예시:
#   .\scripts\test-stream.ps1
#   $env:PATTERN = 'smptebars'; .\scripts\test-stream.ps1
#   $env:PATTERN = 'black'; .\scripts\test-stream.ps1
#   $env:PATTERN = 'blue'; .\scripts\test-stream.ps1
#   $env:PATTERN = 'smptehdbars'; $env:SIZE = '1920x1080'; .\scripts\test-stream.ps1
#   .\scripts\test-stream.ps1 -File .\sample.mp4
#
# 영상 파일을 지정하면 PATTERN보다 영상 파일이 우선한다.
# 송출이 끊기면 3초 뒤 재접속한다.

param(
  [string]$File
)

$ErrorActionPreference = 'Stop'

function Get-Setting([string]$Name, [string]$Default) {
  $value = [Environment]::GetEnvironmentVariable($Name)
  if ([string]::IsNullOrEmpty($value)) {
    return $Default
  }
  return $value
}

# 설정
$rtspUrl = Get-Setting 'RTSP_URL' 'rtsp://127.0.0.1:8554/robot-cam'
$size = Get-Setting 'SIZE' '1280x720'
$fps = Get-Setting 'FPS' '30'
$bitrate = Get-Setting 'BITRATE' '2M'
$pattern = (Get-Setting 'PATTERN' 'testsrc2').ToLowerInvariant()
$reconnectSeconds = 3

# FFmpeg 확인
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  throw 'ffmpeg가 필요합니다. (예: winget install Gyan.FFmpeg)'
}

if ($File -and -not (Test-Path -LiteralPath $File -PathType Leaf)) {
  throw "영상 파일이 없습니다: $File"
}

# 입력 소스 구성
if ($File) {
  $inputArgs = @('-stream_loop', '-1', '-i', $File)
  Write-Host "Input: video file ($File)"
} else {
  switch ($pattern) {
    { $_ -in @('testsrc', 'testsrc2', 'smptebars', 'smptehdbars') } {
      $source = "${pattern}=size=${size}:rate=$fps"
      break
    }

    { $_ -in @('black', 'white', 'red', 'green', 'blue', 'gray') } {
      $source = "color=c=${pattern}:size=${size}:rate=$fps"
      break
    }

    'mandelbrot' {
      $source = "mandelbrot=size=${size}:rate=$fps"
      break
    }

    default {
      throw @"
지원하지 않는 PATTERN: $pattern

사용 가능:
  testsrc, testsrc2, smptebars, smptehdbars,
  black, white, red, green, blue, gray, mandelbrot
"@
    }
  }

  $inputArgs = @('-f', 'lavfi', '-i', $source)
  Write-Host "Pattern: $pattern"
}

# drawtext용 Windows 글꼴
# 글꼴이 없으면 시각 표시 없이 송출한다.
$filter = "scale=$size,fps=$fps"
$font = Join-Path $env:WINDIR 'Fonts\consola.ttf'

if (Test-Path -LiteralPath $font) {
  # FFmpeg 필터 문법에서 ':'는 이스케이프하고 경로 구분자는 '/'로 쓴다.
  $fontPath = ($font -replace '\\', '/') -replace ':', '\:'

  $filter += ",drawtext=fontfile='${fontPath}':text='%{localtime\:%T}  frame %{n}'"
  $filter += ':x=24:y=24:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=8'
} else {
  Write-Host '글꼴 파일을 찾지 못해 시각 표시 없이 송출합니다.' -ForegroundColor DarkGray
}

# WebRTC 호환 H.264 설정
# B프레임 없이 1초마다 키프레임을 생성한다.
$ffmpegArgs = @(
  '-hide_banner',
  '-loglevel', 'warning',
  '-stats',
  '-re'
) + $inputArgs + @(
  '-an',
  '-vf', $filter,
  '-c:v', 'libx264',
  '-preset', 'veryfast',
  '-tune', 'zerolatency',
  '-profile:v', 'baseline',
  '-bf', '0',
  '-g', $fps,
  '-b:v', $bitrate,
  '-pix_fmt', 'yuv420p',
  '-f', 'rtsp',
  '-rtsp_transport', 'tcp',
  $rtspUrl
)

# Ctrl+C로 종료할 때 별도 재접속은 하지 않는다.
while ($true) {
  Write-Host "Publishing to $rtspUrl ($size, ${fps}fps, $bitrate) ..."

  & ffmpeg @ffmpegArgs

  if ($LASTEXITCODE -eq 0) {
    Write-Host 'FFmpeg exited normally.'
  } else {
    Write-Host "FFmpeg exited with code $LASTEXITCODE."
  }

  Write-Host "Publishing stopped. Retrying in ${reconnectSeconds}s ... (Ctrl+C to stop)"
  Start-Sleep -Seconds $reconnectSeconds
}