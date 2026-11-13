# 로컬 개발용: 로봇 카메라 대신 테스트 영상을 MediaMTX에 송출한다.
# 전방 카메라(robot-front)와 하단 카메라(robot-bottom) 두 경로로 동시에 보낸다.
# 대시보드 카메라 카드(WHEP)가 이 영상을 받아 재생한다.
# 두 카메라는 서로 다른 영상을 보내 화면만 보고도 구분할 수 있다.
#   - 테스트 패턴: 전방은 testsrc2(움직이는 패턴), 하단은 smptehdbars(컬러 바)
#   - 이름표: 왼쪽 위에 FRONT(파란 상자) / BOTTOM(주황 상자)
#   - -File만 주면 하단은 같은 파일을 흑백으로 바꿔 보낸다.
#
# 사용법:
#   .\scripts\test-stream.ps1 [-File <전방 영상 파일>] [-BottomFile <하단 영상 파일>]
#
# 테스트 패턴 (FRONT_PATTERN, BOTTOM_PATTERN, PATTERN 환경 변수):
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
#   FRONT_RTSP_URL   기본값: rtsp://127.0.0.1:8554/robot-front
#   BOTTOM_RTSP_URL  기본값: rtsp://127.0.0.1:8554/robot-bottom
#   SIZE             기본값: 1280x720
#   FPS              기본값: 30
#   BITRATE          기본값: 2M
#   FRONT_PATTERN    전방 패턴. 기본값: PATTERN, 없으면 testsrc2
#   BOTTOM_PATTERN   하단 패턴. 기본값: PATTERN, 없으면 smptehdbars
#   PATTERN          두 카메라 패턴을 한 번에 정한다. 기본값: 없음
#
# 예시:
#   .\scripts\test-stream.ps1
#   $env:BOTTOM_PATTERN = 'mandelbrot'; .\scripts\test-stream.ps1
#   $env:PATTERN = 'smptebars'; .\scripts\test-stream.ps1
#   $env:PATTERN = 'black'; .\scripts\test-stream.ps1
#   $env:PATTERN = 'blue'; .\scripts\test-stream.ps1
#   $env:PATTERN = 'smptehdbars'; $env:SIZE = '1920x1080'; .\scripts\test-stream.ps1
#   .\scripts\test-stream.ps1 -File .\sample.mp4
#   .\scripts\test-stream.ps1 -File .\front.mp4 -BottomFile .\bottom.mp4
#
# 영상 파일을 지정하면 PATTERN보다 영상 파일이 우선한다.
# 송출이 끊기면 3초 뒤 카메라별로 재접속한다.

param(
  [string]$File,
  [string]$BottomFile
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
$frontUrl = Get-Setting 'FRONT_RTSP_URL' 'rtsp://127.0.0.1:8554/robot-front'
$bottomUrl = Get-Setting 'BOTTOM_RTSP_URL' 'rtsp://127.0.0.1:8554/robot-bottom'
$size = Get-Setting 'SIZE' '1280x720'
$fps = Get-Setting 'FPS' '30'
$bitrate = Get-Setting 'BITRATE' '2M'
$sharedPattern = Get-Setting 'PATTERN' ''
$frontPattern = (Get-Setting 'FRONT_PATTERN' $(if ($sharedPattern) { $sharedPattern } else { 'testsrc2' })).ToLowerInvariant()
$bottomPattern = (Get-Setting 'BOTTOM_PATTERN' $(if ($sharedPattern) { $sharedPattern } else { 'smptehdbars' })).ToLowerInvariant()
$reconnectSeconds = 3

# FFmpeg 확인
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  throw 'ffmpeg가 필요합니다. (예: winget install Gyan.FFmpeg)'
}

# 하단 파일을 주지 않으면 전방과 같은 파일을 쓰고, 구분되도록 흑백으로 바꾼다.
$bottomExtraFilter = ''
if ($File -and -not $BottomFile) {
  $BottomFile = $File
  $bottomExtraFilter = 'hue=s=0'
}
if ($BottomFile -and -not $File) {
  throw '-BottomFile만 지정할 수 없습니다. 전방 영상 파일(-File)도 함께 지정하세요.'
}
foreach ($path in @($File, $BottomFile)) {
  if ($path -and -not (Test-Path -LiteralPath $path -PathType Leaf)) {
    throw "영상 파일이 없습니다: $path"
  }
}

# 패턴 이름을 ffmpeg lavfi 소스로 바꾼다.
function Get-PatternSource([string]$Pattern) {
  switch ($Pattern) {
    { $_ -in @('testsrc', 'testsrc2', 'smptebars', 'smptehdbars') } {
      return "${Pattern}=size=${size}:rate=$fps"
    }
    { $_ -in @('black', 'white', 'red', 'green', 'blue', 'gray') } {
      return "color=c=${Pattern}:size=${size}:rate=$fps"
    }
    'mandelbrot' {
      return "mandelbrot=size=${size}:rate=$fps"
    }
    default {
      throw @"
지원하지 않는 패턴: $Pattern

사용 가능:
  testsrc, testsrc2, smptebars, smptehdbars,
  black, white, red, green, blue, gray, mandelbrot
"@
    }
  }
}

# 카메라별 입력 소스 구성 (파일이 없을 때 쓰는 테스트 패턴)
$frontSource = $null
$bottomSource = $null
if ($File) {
  $grayNote = if ($bottomExtraFilter) { ', grayscale' } else { '' }
  Write-Host "Input: video file (front=$File, bottom=$BottomFile$grayNote)"
} else {
  $frontSource = Get-PatternSource $frontPattern
  $bottomSource = Get-PatternSource $bottomPattern
  Write-Host "Pattern: front=$frontPattern, bottom=$bottomPattern"
}

# drawtext용 Windows 글꼴
# 글꼴이 없으면 시각 표시 없이 송출한다.
$font = Join-Path $env:WINDIR 'Fonts\consola.ttf'
$hasFont = Test-Path -LiteralPath $font
if (-not $hasFont) {
  Write-Host '글꼴 파일을 찾지 못해 시각 표시 없이 송출합니다.' -ForegroundColor DarkGray
}

<#
카메라 하나의 ffmpeg 인자를 만든다. 카메라 이름표(FRONT, BOTTOM)가 카메라별 색 상자에 찍힌다.
Start-Process는 인자를 따옴표 없이 이어 붙이므로 공백이 들어갈 수 있는 값(파일 경로, 필터)은 큰따옴표로 감싼다.
#>
function New-FfmpegArgs(
  [string]$Label,
  [string]$Url,
  [string]$InputFile,
  [string]$Source,
  [string]$BoxColor,
  [string]$ExtraFilter
) {
  $filter = "scale=$size,fps=$fps"
  if ($ExtraFilter) {
    $filter += ",$ExtraFilter"
  }
  if ($hasFont) {
    # FFmpeg 필터 문법에서 ':'는 이스케이프하고 경로 구분자는 '/'로 쓴다.
    $fontPath = ($font -replace '\\', '/') -replace ':', '\:'

    $filter += ",drawtext=fontfile='${fontPath}':text='${Label}  %{localtime\:%T}  frame %{n}'"
    $filter += ":x=24:y=24:fontsize=40:fontcolor=white:box=1:boxcolor=${BoxColor}:boxborderw=8"
  }

  if ($InputFile) {
    $inputArgs = @('-stream_loop', '-1', '-i', "`"$InputFile`"")
  } else {
    $inputArgs = @('-f', 'lavfi', '-i', "`"$Source`"")
  }

  # WebRTC 호환 H.264 설정
  # B프레임 없이 1초마다 키프레임을 생성한다.
  # 두 송출의 진행 표시가 섞이지 않도록 -stats는 켜지 않는다.
  return @(
    '-hide_banner',
    '-loglevel', 'warning',
    '-nostats',
    '-re'
  ) + $inputArgs + @(
    '-an',
    '-vf', "`"$filter`"",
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
    $Url
  )
}

$streams = @(
  @{ Label = 'FRONT'; Url = $frontUrl; File = $File; Source = $frontSource; BoxColor = '0x1d4ed8@0.85'; Extra = '' }
  @{ Label = 'BOTTOM'; Url = $bottomUrl; File = $BottomFile; Source = $bottomSource; BoxColor = '0xc2410c@0.85'; Extra = $bottomExtraFilter }
)
foreach ($stream in $streams) {
  $stream.Args = New-FfmpegArgs $stream.Label $stream.Url $stream.File $stream.Source $stream.BoxColor $stream.Extra
  $stream.Process = $null
  $stream.RetryAt = [DateTime]::MinValue
}

# 두 송출을 각각 별도 프로세스로 띄우고, 끊긴 쪽만 3초 뒤 다시 붙인다.
# Ctrl+C로 종료하면 finally에서 남은 ffmpeg를 모두 정리한다.
try {
  while ($true) {
    foreach ($stream in $streams) {
      if ($stream.Process -and $stream.Process.HasExited) {
        Write-Host "[$($stream.Label)] FFmpeg exited with code $($stream.Process.ExitCode)."
        Write-Host "[$($stream.Label)] Publishing stopped. Retrying in ${reconnectSeconds}s ... (Ctrl+C to stop)"
        $stream.Process = $null
        $stream.RetryAt = (Get-Date).AddSeconds($reconnectSeconds)
      }

      if (-not $stream.Process -and (Get-Date) -ge $stream.RetryAt) {
        Write-Host "[$($stream.Label)] Publishing to $($stream.Url) ($size, ${fps}fps, $bitrate) ..."
        $stream.Process = Start-Process -FilePath 'ffmpeg' -ArgumentList $stream.Args -NoNewWindow -PassThru
      }
    }
    Start-Sleep -Milliseconds 500
  }
} finally {
  foreach ($stream in $streams) {
    if ($stream.Process -and -not $stream.Process.HasExited) {
      Stop-Process -Id $stream.Process.Id -Force -ErrorAction SilentlyContinue
    }
  }
}
