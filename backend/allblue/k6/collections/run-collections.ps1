# 수거 기록 API(목록, 요약, 추이, 히트맵) 응답 속도 측정 (Windows PowerShell). 시드 데이터를 넣고 k6를 실행한 뒤 리포트를
# k6/collections/results/에 저장하고, 끝나면 시드한 데이터를 정리한다.
#
# 사용법: .\k6\collections\run-collections.ps1 [-Count 10000] [-Iterations 100] [-Label before-index]
# 환경 변수(모두 선택):
#   BASE_URL(http://localhost:8080) DB_USERNAME(postgres) DB_NAME(allblue)
#   SEED_DAYS(30, 시드를 퍼뜨릴 최근 일수) PAGE_SIZE(20) DEEP_PAGES(100)
#   SKIP_SEED(1이면 시드와 정리를 모두 생략) KEEP_DATA(1이면 측정 후 정리를 생략)
#
# 필요한 것: k6(v0.49 이상), 실행 중인 서버, docker compose의 allblue-postgres 컨테이너
# 주의: 시드 전과 측정 후에 로컬 DB의 collections를 비운다.

param(
	[int]$Count = 10000,
	[int]$Iterations = 100,
	[string]$Label = ''
)

$ErrorActionPreference = 'Stop'

function Get-Setting([string]$Name, [string]$Default) {
	$value = [Environment]::GetEnvironmentVariable($Name)
	if ([string]::IsNullOrEmpty($value)) { $Default } else { $value }
}

# backend/allblue 에서 실행한다. (이 파일은 k6/collections/ 안에 있다.)
Set-Location (Join-Path $PSScriptRoot '../..')

$dir = 'k6/collections'
$baseUrl = Get-Setting 'BASE_URL' 'http://localhost:8080'
$dbUser = Get-Setting 'DB_USERNAME' 'postgres'
$dbName = Get-Setting 'DB_NAME' 'allblue'
$seedDays = Get-Setting 'SEED_DAYS' '30'
$pageSize = Get-Setting 'PAGE_SIZE' '20'
$deepPages = Get-Setting 'DEEP_PAGES' '100'

if (-not (Get-Command k6 -ErrorAction SilentlyContinue)) {
	Write-Error 'k6 is required. See the k6 install section in README.md.'
}

# 서버가 떠 있지 않으면 시드(TRUNCATE)로 기존 데이터를 지우기 전에 멈춘다.
try {
	Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/api/collections/summary" | Out-Null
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
		Write-Host "Seeding $Count collections over the last $seedDays days..."
		$seeded = $true
		Get-Content -Raw "$dir/seed-collections.sql" |
			docker exec -i allblue-postgres psql -U $dbUser -d $dbName -v ON_ERROR_STOP=1 `
				-v "count=$Count" -v "days=$seedDays" -f -
		if ($LASTEXITCODE -ne 0) { Write-Error 'Seeding failed.' }
	}

	New-Item -ItemType Directory -Force "$dir/results" | Out-Null
	$suffix = if ($Label) { "-$Label" } else { '' }
	$runName = 'collections-{0}rows-{1}{2}' -f $Count, (Get-Date -Format 'yyyyMMdd-HHmmss'), $suffix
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
		-e "PAGE_SIZE=$pageSize" `
		-e "DEEP_PAGES=$deepPages" `
		-e "SEED_COUNT=$Count" `
		-e "RESULT_FILE=$dir/results/$runName.json" `
		"$dir/collections.js"
	$status = $LASTEXITCODE

	Write-Host "Saved: $dir/results/$runName.html, $dir/results/$runName.json"
} finally {
	# 측정이 끝나거나 중간에 실패·중단(Ctrl+C)돼도 시드한 데이터를 정리한다.
	if ($seeded -and (Get-Setting 'KEEP_DATA' '0') -ne '1') {
		Write-Host 'Cleaning up seeded collections...'
		'TRUNCATE collections RESTART IDENTITY;' |
			docker exec -i allblue-postgres psql -U $dbUser -d $dbName -v ON_ERROR_STOP=1 -q -f -
		if ($LASTEXITCODE -ne 0) { Write-Warning 'Cleanup failed. Please empty collections manually.' }
	}
}

exit $status
