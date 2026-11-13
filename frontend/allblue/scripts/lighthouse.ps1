# 빌드 결과를 Lighthouse로 측정한다(Windows PowerShell용). macOS·Linux의 `pnpm lighthouse`와 같은 일을 한다.
#
# 사용법:
#   pnpm lighthouse:win
#   .\scripts\lighthouse.ps1
#
# 순서:
#   1. VITE_API_BASE_URL을 빈 값으로 두고 프로덕션 빌드(dist/)
#   2. vite preview를 4173 포트로 실행
#   3. http://localhost:4173을 Lighthouse로 측정
#   4. preview 서버 종료
#
# 결과: reports\lighthouse.html (gitignore 대상)
#
# 사전 준비: Chrome 설치, 인터넷 연결(pnpm dlx가 lighthouse를 내려받음)
# 4173 포트를 다른 프로세스가 쓰고 있으면 preview가 뜨지 않아 실패한다.

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

$Port = 4173
$Url = "http://localhost:$Port"
$LighthouseVersion = "12.6.1"
$ReportPath = "./reports/lighthouse.html"

# pnpm을 VITE_API_BASE_URL이 빈 값인 환경으로 실행한다.
# 빈 값은 정상 값이다. src/api/client.ts는 값이 아예 없을 때만 앱 시작 시 오류를 던진다.
# Windows에서는 `$env:이름 = ""`가 변수를 지워 버리므로, 프로세스 시작 정보로 빈 값을 넘긴다.
function Start-Pnpm {
  param(
    [string]$Arguments,
    [bool]$HideWindow = $false
  )
  $info = New-Object System.Diagnostics.ProcessStartInfo
  $info.FileName = "pnpm.cmd"
  $info.Arguments = $Arguments
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $HideWindow
  $info.EnvironmentVariables["VITE_API_BASE_URL"] = ""
  return [System.Diagnostics.Process]::Start($info)
}

# 프로세스와 그 자식(pnpm → node)을 함께 종료한다.
function Stop-ProcessTree {
  param([System.Diagnostics.Process]$Process)
  if ($null -ne $Process -and -not $Process.HasExited) {
    & taskkill /PID $Process.Id /T /F | Out-Null
  }
}

Write-Host "==> 빌드"
$build = Start-Pnpm -Arguments "build"
$build.WaitForExit()
if ($build.ExitCode -ne 0) {
  Write-Error "빌드에 실패했습니다(종료 코드 $($build.ExitCode))."
  exit $build.ExitCode
}

New-Item -ItemType Directory -Force "reports" | Out-Null

Write-Host "==> preview 서버 시작 ($Url)"
$preview = Start-Pnpm -Arguments "exec vite preview --port $Port --strictPort" -HideWindow $true
$status = 1
try {
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    if ($preview.HasExited) {
      Write-Error "preview 서버가 시작되지 않았습니다. $Port 포트를 다른 프로세스가 쓰고 있는지 확인하세요."
      exit 1
    }
    try {
      Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 | Out-Null
      $ready = $true
      break
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }
  if (-not $ready) {
    Write-Error "preview 서버가 30초 안에 응답하지 않았습니다."
    exit 1
  }

  Write-Host "==> Lighthouse 측정"
  & pnpm dlx "lighthouse@$LighthouseVersion" $Url --output html --output-path $ReportPath --quiet
  $status = $LASTEXITCODE
} finally {
  Stop-ProcessTree -Process $preview
}

if ($status -eq 0) {
  Write-Host "==> 완료: $ReportPath"
}
exit $status
