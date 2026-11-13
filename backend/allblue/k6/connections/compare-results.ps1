# k6/connections/results/ 의 요약 JSON 두 개를 비교한다. (Windows PowerShell)
#
# 사용법: .\k6\connections\compare-results.ps1 <이전.json> <이후.json>
# 인자를 생략하면 k6/connections/results/ 에서 가장 최근 결과 두 개를 (오래된 것 -> 최신 순으로) 비교한다.
#
# 필요한 것: Node.js 18 이상 (비교 로직은 compare-results.mjs)

param(
	[string]$Before,
	[string]$After
)

$ErrorActionPreference = 'Stop'

Set-Location (Join-Path $PSScriptRoot '../..')

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
	Write-Error 'Node.js 18 or later is required.'
}
$major = [int](node -p 'process.versions.node.split(".")[0]')
if ($major -lt 18) {
	Write-Error "Node.js 18 or later is required. Current: $(node -v)"
}

if (-not $Before -or -not $After) {
	# 파일명 정렬은 시간순이 아니므로(시드 건수가 앞에 있음) 수정 시각으로 고른다.
	$latest = @(Get-ChildItem 'k6/connections/results/*.json' -ErrorAction SilentlyContinue |
		Sort-Object LastWriteTime -Descending | Select-Object -First 2)
	if ($latest.Count -lt 2) {
		Write-Error 'At least two result files are required in k6/connections/results/.'
	}
	$Before = $latest[1].FullName
	$After = $latest[0].FullName
}

node k6/connections/compare-results.mjs $Before $After
exit $LASTEXITCODE
