# 로봇 상태 리플레이 API 응답 속도 측정 (Windows PowerShell). 시드 데이터를 넣고 k6를 실행한 뒤 리포트를
# k6/robots/results/에 저장하고, 끝나면 시드한 데이터를 정리한다.
#
# 사용법: .\k6\robots\run-robots.ps1 [-Hours 24] [-Iterations 100] [-Label baseline]
# 환경 변수(모두 선택):
#   BASE_URL(http://localhost:8080) DB_USERNAME(postgres) DB_NAME(allblue)
#   SKIP_SEED(1이면 시드와 정리를 모두 생략) KEEP_DATA(1이면 측정 후 정리를 생략)
#
# 필요한 것: k6(v0.49 이상), 실행 중인 서버, docker compose의 allblue-postgres 컨테이너
# 주의: 시드 전과 측정 후에 로컬 DB의 robot_states를 비운다.

param(
	[int]$Hours = 24,
	[int]$Iterations = 100,
	[string]$Label = ''
)

$ErrorActionPreference = 'Stop'

function Get-Setting([string]$Name, [string]$Default) {
	$value = [Environment]::GetEnvironmentVariable($Name)
	if ([string]::IsNullOrEmpty($value)) { $Default } else { $value }
}

# backend/allblue 에서 실행한다. (이 파일은 k6/robots/ 안에 있다.)
Set-Location (Join-Path $PSScriptRoot '../..')

$dir = 'k6/robots'
# 0.5초 주기라 시간당 7,200행
$count = $Hours * 7200
$baseUrl = Get-Setting 'BASE_URL' 'http://localhost:8080'
$dbUser = Get-Setting 'DB_USERNAME' 'postgres'
$dbName = Get-Setting 'DB_NAME' 'allblue'

if (-not (Get-Command k6 -ErrorAction SilentlyContinue)) {
	Write-Error 'k6 is required. See the k6 install section in README.md.'
}

# 서버가 떠 있지 않으면 시드(TRUNCATE)로 기존 데이터를 지우기 전에 멈춘다.
try {
	Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/api/robots/replay" | Out-Null
} catch {
	Write-Error "Cannot reach the server at $baseUrl. Start the server first. (No data was changed)"
}

$status = 0
$seeded = $false
try {
	if ((Get-Setting 'SKIP_SEED' '0') -ne '1') {
		if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
			Write-Error 'docker is required to seed data.'
		}
		Write-Host "Seeding $count robot_states over the last $Hours hours..."
		$seeded = $true
		Get-Content -Raw "$dir/seed-robot-states.sql" |
			docker exec -i allblue-postgres psql -U $dbUser -d $dbName -v ON_ERROR_STOP=1 `
				-v "hours=$Hours" -f -
		if ($LASTEXITCODE -ne 0) { Write-Error 'Seeding failed.' }
	}

	New-Item -ItemType Directory -Force "$dir/results" | Out-Null
	$suffix = if ($Label) { "-$Label" } else { '' }
	$runName = 'robots-{0}h-{1}{2}' -f $Hours, (Get-Date -Format 'yyyyMMdd-HHmmss'), $suffix
	Write-Host "Running k6 (report: $dir/results/$runName.html, .json)"

	# HTML 리포트는 k6 내장 웹 대시보드의 내보내기를 쓴다. 포트를 열 필요가 없어서 서버는 끈다(-1).
	# 수집 간격이 기본 10초면 20초보다 짧은 측정은 리포트가 생략되므로 1초로 줄인다.
	$env:K6_WEB_DASHBOARD = 'true'
	$env:K6_WEB_DASHBOARD_PORT = '-1'
	$env:K6_WEB_DASHBOARD_PERIOD = '1s'
	$env:K6_WEB_DASHBOARD_EXPORT = "$dir/results/$runName.html"

	k6 run `
		-e "BASE_URL=$baseUrl" `
		-e "ITERATIONS=$Iterations" `
		-e "SEED_COUNT=$count" `
		-e "SEED_HOURS=$Hours" `
		-e "RESULT_FILE=$dir/results/$runName.json" `
		"$dir/robots.js"
	$status = $LASTEXITCODE

	Write-Host "Saved: $dir/results/$runName.html, $dir/results/$runName.json"
} finally {
	# 측정이 끝나거나 중간에 실패·중단(Ctrl+C)돼도 시드한 데이터를 정리한다.
	if ($seeded -and (Get-Setting 'KEEP_DATA' '0') -ne '1') {
		Write-Host 'Cleaning up seeded robot_states...'
		'TRUNCATE robot_states;' |
			docker exec -i allblue-postgres psql -U $dbUser -d $dbName -v ON_ERROR_STOP=1 -q -f -
		if ($LASTEXITCODE -ne 0) { Write-Warning 'Cleanup failed. Please empty robot_states manually.' }
	}
}

exit $status
