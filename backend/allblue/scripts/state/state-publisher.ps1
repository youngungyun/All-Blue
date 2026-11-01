# 로컬 개발용: robot/state 토픽에 임의의 로봇 상태를 무한히 발행한다. (Windows PowerShell)
#
# 페이로드
#   - ts: 발행 시각(에포크 밀리초)
#   - depth_m: 1.000~20.000 m 안에서 매번 ±0.05 m씩 움직인다
#   - q: roll, pitch, yaw로 만든 단위 쿼터니언. roll과 pitch는 ±15도 안에서 매번 ±2도씩 기울고,
#        yaw는 매번 ±5도씩 돈다
#   - rc: 8개 명령 중 하나. 5번에 1번꼴로 바뀐다
#   - SensorFailPercent(%) 확률로 q, depth_m을 각각 null로 보낸다(센서 이상)
#
# 사용법: .\state-publisher.ps1      (종료: Ctrl+C)
#         .\state-publisher.ps1 -PeriodSeconds 1 -SensorFailPercent 10
# 환경 변수(모두 선택):
#   MQTT_HOST(localhost) MQTT_PORT(1883) MQTT_USERNAME(allblue) MQTT_PASSWORD(allblue) MQTT_TOPIC(robot/state)
#
# mosquitto_pub가 있으면 그것을, 없으면 로컬 Mosquitto 컨테이너(allblue-mosquitto)를 쓴다.

param(
	[double]$PeriodSeconds = 0.5,
	[int]$SensorFailPercent = 2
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
$topic = Get-Setting 'MQTT_TOPIC' 'robot/state'

$rcCommands = @('forward', 'backward', 'left', 'right', 'up', 'down', 'stop', 'no_signal')
# roll, pitch의 최대 기울기(도)
$maxTilt = 15
# 0.5초 주기면 10초에 한 번 로그를 찍는다.
$logEvery = 20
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

Write-Host "Publishing robot states to '$topic' every ${PeriodSeconds}s. Ctrl+C to stop."

# 메시지 한 줄 = 로봇 상태 하나. 로그는 Write-Host로 찍어 파이프(메시지)와 섞이지 않게 한다.
& {
	$count = 0
	$depthMilli = 5000
	$roll = 0
	$pitch = 0
	$yaw = 0
	$rc = 'stop'
	$periodMs = [int]($PeriodSeconds * 1000)
	$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
	$nextMs = 0
	while ($true) {
		$count++

		$depthMilli = [Math]::Min(20000, [Math]::Max(1000, $depthMilli + (Get-Random -Minimum -50 -Maximum 51)))
		$roll = [Math]::Min($maxTilt, [Math]::Max(-$maxTilt, $roll + (Get-Random -Minimum -2 -Maximum 3)))
		$pitch = [Math]::Min($maxTilt, [Math]::Max(-$maxTilt, $pitch + (Get-Random -Minimum -2 -Maximum 3)))
		$yaw = ($yaw + (Get-Random -Minimum -5 -Maximum 6) + 360) % 360
		if ((Get-Random -Maximum 5) -eq 0) {
			$rc = $rcCommands | Get-Random
		}

		if ((Get-Random -Maximum 100) -lt $SensorFailPercent) {
			$depth = 'null'
		} else {
			$depth = ($depthMilli / 1000).ToString('0.000', $invariant)
		}
		if ((Get-Random -Maximum 100) -lt $SensorFailPercent) {
			$q = 'null'
		} else {
			# roll, pitch, yaw(도)로 만든 단위 쿼터니언(ZYX 순서)
			$h = [Math]::PI / 360
			$cr = [Math]::Cos($roll * $h); $sr = [Math]::Sin($roll * $h)
			$cp = [Math]::Cos($pitch * $h); $sp = [Math]::Sin($pitch * $h)
			$cy = [Math]::Cos($yaw * $h); $sy = [Math]::Sin($yaw * $h)
			$w = ($cr * $cp * $cy + $sr * $sp * $sy).ToString('0.0000', $invariant)
			$x = ($sr * $cp * $cy - $cr * $sp * $sy).ToString('0.0000', $invariant)
			$y = ($cr * $sp * $cy + $sr * $cp * $sy).ToString('0.0000', $invariant)
			$z = ($cr * $cp * $sy - $sr * $sp * $cy).ToString('0.0000', $invariant)
			$q = "{`"w`":$w,`"x`":$x,`"y`":$y,`"z`":$z}"
		}

		$ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
		"{`"ts`":$ts,`"depth_m`":$depth,`"q`":$q,`"rc`":`"$rc`"}"
		if ($count % $logEvery -eq 1) {
			Write-Host ("[{0}] sent #{1}, depth_m={2}, roll={3}, pitch={4}, yaw={5}, rc={6}" -f
				(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $count, $depth, $roll, $pitch, $yaw, $rc)
		}

		# 메시지를 만드는 시간이 주기에 더해지지 않도록 다음 발행 예정 시각까지만 쉰다.
		$nextMs += $periodMs
		$remainingMs = $nextMs - $stopwatch.ElapsedMilliseconds
		if ($remainingMs -gt 0) {
			Start-Sleep -Milliseconds $remainingMs
		} elseif ($remainingMs -lt -$periodMs) {
			# 한 주기 넘게 밀렸으면(절전 등) 몰아서 보내지 않고 지금부터 다시 센다.
			$nextMs = $stopwatch.ElapsedMilliseconds
		}
	}
} | & $exe @pubArgs
