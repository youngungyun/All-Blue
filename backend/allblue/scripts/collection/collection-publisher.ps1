# 로컬 개발용: robot/collection 토픽에 임의의 수거 이벤트를 무한히 발행한다. (Windows PowerShell)
#
# 페이로드
#   - event_id: 매번 새 UUID
#   - ts: 발행 시각(에포크 밀리초)
#   - species: "starfish" 또는 "sea_urchin" 중 임의
#   - depth_m: 1.000~20.000 사이 임의 값
#
# 사용법: .\collection-publisher.ps1      (종료: Ctrl+C)
#         .\collection-publisher.ps1 -PeriodSeconds 1
# 환경 변수(모두 선택):
#   MQTT_HOST(localhost) MQTT_PORT(1883) MQTT_USERNAME(allblue) MQTT_PASSWORD(allblue) MQTT_TOPIC(robot/collection)
#
# mosquitto_pub가 있으면 그것을, 없으면 로컬 Mosquitto 컨테이너(allblue-mosquitto)를 쓴다.

param(
	[double]$PeriodSeconds = 30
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
$topic = Get-Setting 'MQTT_TOPIC' 'robot/collection'

$species = @('starfish', 'sea_urchin')
# 로캘에 따라 소수점이 쉼표로 찍히지 않도록 고정한다
$invariant = [System.Globalization.CultureInfo]::InvariantCulture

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

Write-Host "Publishing collection events to '$topic' every ${PeriodSeconds}s. Ctrl+C to stop."

# 메시지 한 줄 = 수거 이벤트 하나. 로그는 Write-Host로 찍어 파이프(메시지)와 섞이지 않게 한다.
& {
	$count = 0
	while ($true) {
		$count++
		$eventId = [guid]::NewGuid().ToString()
		$kind = $species | Get-Random
		# 1000~20000을 뽑아 1.000~20.000 m로 쓴다
		$depth = ((Get-Random -Minimum 1000 -Maximum 20001) / 1000).ToString('0.000', $invariant)
		$ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
		"{`"event_id`":`"$eventId`",`"ts`":$ts,`"species`":`"$kind`",`"depth_m`":$depth}"
		Write-Host ("[{0}] sent #{1}, event_id={2}, species={3}, depth_m={4}" -f
			(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $count, $eventId, $kind, $depth)
		Start-Sleep -Milliseconds ([int]($PeriodSeconds * 1000))
	}
} | & $exe @pubArgs
