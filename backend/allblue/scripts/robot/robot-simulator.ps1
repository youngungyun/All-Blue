# 로컬 개발용: 로봇 대신 heartbeat, 로봇 상태, 수거 이벤트 발행기를 한꺼번에 실행한다. (Windows PowerShell)
#
# 실행하는 발행기 (각각의 페이로드와 주기는 해당 스크립트 참고)
#   - heartbeat : scripts\heartbeat\heartbeat-publisher.ps1   (robot/heartbeat, 기본 1초)
#   - state     : scripts\state\state-publisher.ps1           (robot/state, 0.5초)
#   - collection: scripts\collection\collection-publisher.ps1 (robot/collection, 30초)
# 발행기마다 백그라운드 작업(Job)으로 실행하고, 로그는 줄마다 [heartbeat], [state], [collection]을 붙여 출력한다.
#
# 사용법: .\robot-simulator.ps1      (종료: Ctrl+C, 모든 발행기가 함께 멈춘다)
#         .\robot-simulator.ps1 -NoCollection -StatePeriodSeconds 1
# 환경 변수(모두 선택):
#   MQTT_HOST, MQTT_PORT, MQTT_USERNAME, MQTT_PASSWORD 는 모든 발행기에 그대로 넘긴다
#
# 발행기마다 같은 이름의 환경 변수(MQTT_TOPIC)를 쓰므로 작업 안에서 비운다. 토픽은 각 발행기의 기본값을 쓴다.

param(
	[switch]$NoHeartbeat,
	[switch]$NoState,
	[switch]$NoCollection,
	[int]$HeartbeatRandomRate = 3,
	[double]$StatePeriodSeconds = 0.5,
	[int]$StateSensorFailPercent = 2,
	[double]$CollectionPeriodSeconds = 30
)

$ErrorActionPreference = 'Stop'

$scriptsDir = Join-Path $PSScriptRoot '..'

$publishers = @()
if (-not $NoHeartbeat) {
	$publishers += @{
		Name = 'heartbeat'
		Path = Join-Path $scriptsDir 'heartbeat/heartbeat-publisher.ps1'
		Args = @{ RandomRate = $HeartbeatRandomRate }
	}
}
if (-not $NoState) {
	$publishers += @{
		Name = 'state'
		Path = Join-Path $scriptsDir 'state/state-publisher.ps1'
		Args = @{ PeriodSeconds = $StatePeriodSeconds; SensorFailPercent = $StateSensorFailPercent }
	}
}
if (-not $NoCollection) {
	$publishers += @{
		Name = 'collection'
		Path = Join-Path $scriptsDir 'collection/collection-publisher.ps1'
		Args = @{ PeriodSeconds = $CollectionPeriodSeconds }
	}
}
if ($publishers.Count -eq 0) {
	Write-Error 'No publisher to run. Remove at least one of -NoHeartbeat, -NoState, -NoCollection.'
}

$jobs = @()
try {
	foreach ($publisher in $publishers) {
		$jobs += Start-Job -Name $publisher.Name -ArgumentList $publisher.Path, $publisher.Args -ScriptBlock {
			param($path, $arguments)
			Remove-Item Env:MQTT_TOPIC -ErrorAction SilentlyContinue
			# 발행 로그(Write-Host, 정보 스트림)와 오류를 출력으로 합쳐 Receive-Job으로 받는다.
			& $path @arguments 6>&1 2>&1
		}
	}
	Write-Host ("Robot simulator started: {0}. Ctrl+C to stop all." -f (($jobs | ForEach-Object Name) -join ', '))

	# 작업마다 새로 나온 로그를 이름을 붙여 출력한다.
	while ($true) {
		foreach ($job in $jobs) {
			Receive-Job -Job $job | ForEach-Object { Write-Host "[$($job.Name)] $_" }
			if ($job.State -eq 'Failed' -or $job.State -eq 'Completed') {
				Write-Host "[$($job.Name)] stopped ($($job.State))"
			}
		}
		$jobs = @($jobs | Where-Object { $_.State -eq 'Running' })
		if ($jobs.Count -eq 0) {
			break
		}
		Start-Sleep -Milliseconds 300
	}
} finally {
	# Ctrl+C로 빠져나와도 모든 발행기를 멈춘다.
	Get-Job | Where-Object { $publishers.Name -contains $_.Name } | Stop-Job -PassThru | Remove-Job -Force
	Write-Host 'Robot simulator stopped.'
}
