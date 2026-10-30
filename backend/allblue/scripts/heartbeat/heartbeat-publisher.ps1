# 로컬 개발용: robot/heartbeat 토픽에 heartbeat를 무한히 발행한다. (Windows PowerShell)
#
# 발행 주기
#   - 기본 1초
#   - 매번 RandomRate(%) 확률로 0.4~8초 사이의 임의 주기를 쓴다. (DELAYED/DISCONNECTED 확인용)
#
# 사용법: .\heartbeat-publisher.ps1      (종료: Ctrl+C)
#         .\heartbeat-publisher.ps1 -RandomRate 50
# 환경 변수(모두 선택):
#   MQTT_HOST(localhost) MQTT_PORT(1883) MQTT_USERNAME(allblue) MQTT_PASSWORD(allblue) MQTT_TOPIC(robot/heartbeat)
#
# mosquitto_pub가 있으면 그것을, 없으면 로컬 Mosquitto 컨테이너(allblue-mosquitto)를 쓴다.

param(
	[int]$RandomRate = 20
)

$ErrorActionPreference = 'Stop'

function Get-Setting([string]$Name, [string]$Default) {
	$value = [Environment]::GetEnvironmentVariable($Name)
	if ([string]::IsNullOrEmpty($value)) { $Default } else { $value }
}

$mqttHost = Get-Setting 'MQTT_HOST' 'localhost'
$port = Get-Setting 'MQTT_PORT' '1883'
$username = Get-Setting 'MQTT_USERNAME' 'allblue'
$password = Get-Setting 'MQTT_PASSWORD' 'allblue'
$topic = Get-Setting 'MQTT_TOPIC' 'robot/heartbeat'

$defaultMs = 1000
$minMs = 400
$maxMs = 8000

if (Get-Command mosquitto_pub -ErrorAction SilentlyContinue) {
	$exe = 'mosquitto_pub'
	$pubArgs = @('-h', $mqttHost, '-p', $port, '-u', $username, '-P', $password, '-t', $topic, '-q', '1', '-l')
} elseif (Get-Command docker -ErrorAction SilentlyContinue) {
	$exe = 'docker'
	$pubArgs = @('exec', '-i', 'allblue-mosquitto', 'mosquitto_pub', '-h', 'localhost', '-p', '1883',
		'-u', $username, '-P', $password, '-t', $topic, '-q', '1', '-l')
} else {
	Write-Error 'mosquitto_pub 또는 docker가 필요합니다.'
}

Write-Host "Publishing heartbeat to '$topic' (random period rate: $RandomRate%). Ctrl+C to stop."

# 메시지 한 줄 = heartbeat 하나. 로그는 Write-Host로 찍어 파이프(메시지)와 섞이지 않게 한다.
& {
	$count = 0
	while ($true) {
		$count++
		if ((Get-Random -Minimum 0 -Maximum 100) -lt $RandomRate) {
			$periodMs = Get-Random -Minimum $minMs -Maximum ($maxMs + 1)
		} else {
			$periodMs = $defaultMs
		}
		"{`"tc`":$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())}"
		Write-Host ("[{0}] sent #{1}, period={2} ms" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff'), $count, $periodMs)
		Start-Sleep -Milliseconds $periodMs
	}
} | & $exe @pubArgs
