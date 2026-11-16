# 로컬 개발용: robot/state 토픽에 임의의 로봇 상태를 무한히 발행한다. (Windows PowerShell)
#
# 페이로드
#   - ts: 발행 시각(에포크 밀리초)
#   - depth_m: 1.000~20.000 m 안에서 매번 ±0.05 m씩 움직인다
#   - angle: roll·pitch·yaw(도, -180~180). 각속도(축별 ±45도/초)를 매번 조금씩 바꾸고 그만큼 현재 자세를 돌린다.
#        자세는 내부에서 쿼터니언으로 이어 돌리고 ZYX(yaw → pitch → roll) 각도로 바꿔 보낸다.
#        결국 모든 방향을 돌아 roll·yaw는 -180~180, pitch는 -90~90 전체를 오간다
#   - rc: 8개 명령 중 하나. 5번에 1번꼴로 바뀐다
#   - SensorFailPercent(%) 확률로 angle, depth_m을 각각 null로 보낸다(센서 이상)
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
# 축별 최대 각속도(도/초)와 한 번에 바뀌는 각속도(도/초)
$maxRate = 45
$rateStep = 6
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
	# 현재 자세(단위 쿼터니언)와 로봇 기준 각속도(도/초)
	$qw = 1.0; $qx = 0.0; $qy = 0.0; $qz = 0.0
	$rateX = 0.0; $rateY = 0.0; $rateZ = 0.0
	$rc = 'stop'
	$periodMs = [int]($PeriodSeconds * 1000)
	$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
	$nextMs = 0
	while ($true) {
		$count++

		$depthMilli = [Math]::Min(20000, [Math]::Max(1000, $depthMilli + (Get-Random -Minimum -50 -Maximum 51)))
		# 각속도를 조금씩 바꾸고, 한 주기 동안 그만큼 돈 회전(dq)을 현재 자세에 곱한다(로봇 기준 회전).
		$rateX = [Math]::Min($maxRate, [Math]::Max(-$maxRate, $rateX + (Get-Random -Minimum (-$rateStep) -Maximum $rateStep)))
		$rateY = [Math]::Min($maxRate, [Math]::Max(-$maxRate, $rateY + (Get-Random -Minimum (-$rateStep) -Maximum $rateStep)))
		$rateZ = [Math]::Min($maxRate, [Math]::Max(-$maxRate, $rateZ + (Get-Random -Minimum (-$rateStep) -Maximum $rateStep)))
		$rate = [Math]::Sqrt($rateX * $rateX + $rateY * $rateY + $rateZ * $rateZ)
		if ($rate -gt 0) {
			$half = $rate * $PeriodSeconds * [Math]::PI / 360
			$s = [Math]::Sin($half) / $rate
			$dw = [Math]::Cos($half); $dx = $rateX * $s; $dy = $rateY * $s; $dz = $rateZ * $s
			$nw = $qw * $dw - $qx * $dx - $qy * $dy - $qz * $dz
			$nx = $qw * $dx + $qx * $dw + $qy * $dz - $qz * $dy
			$ny = $qw * $dy - $qx * $dz + $qy * $dw + $qz * $dx
			$nz = $qw * $dz + $qx * $dy - $qy * $dx + $qz * $dw
			# 계산 오차가 쌓이지 않도록 길이를 1로 맞춘다.
			$norm = [Math]::Sqrt($nw * $nw + $nx * $nx + $ny * $ny + $nz * $nz)
			$qw = $nw / $norm; $qx = $nx / $norm; $qy = $ny / $norm; $qz = $nz / $norm
		}
		# ZYX(yaw → pitch → roll) 각도(도)로 바꾼다.
		$toDeg = 180 / [Math]::PI
		$roll = [Math]::Atan2(2 * ($qw * $qx + $qy * $qz), 1 - 2 * ($qx * $qx + $qy * $qy)) * $toDeg
		$sinPitch = [Math]::Min(1, [Math]::Max(-1, 2 * ($qw * $qy - $qz * $qx)))
		$pitch = [Math]::Asin($sinPitch) * $toDeg
		$yaw = [Math]::Atan2(2 * ($qw * $qz + $qx * $qy), 1 - 2 * ($qy * $qy + $qz * $qz)) * $toDeg
		if ((Get-Random -Maximum 5) -eq 0) {
			$rc = $rcCommands | Get-Random
		}

		if ((Get-Random -Maximum 100) -lt $SensorFailPercent) {
			$depth = 'null'
		} else {
			$depth = ($depthMilli / 1000).ToString('0.000', $invariant)
		}
		if ((Get-Random -Maximum 100) -lt $SensorFailPercent) {
			$angle = 'null'
		} else {
			$r = $roll.ToString('0.00', $invariant)
			$p = $pitch.ToString('0.00', $invariant)
			$y = $yaw.ToString('0.00', $invariant)
			$angle = "{`"roll`":$r,`"pitch`":$p,`"yaw`":$y}"
		}

		$ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
		"{`"ts`":$ts,`"depth_m`":$depth,`"angle`":$angle,`"rc`":`"$rc`"}"
		if ($count % $logEvery -eq 1) {
			Write-Host ("[{0}] sent #{1}, depth_m={2}, angle=({3}, {4}, {5}), rc={6}" -f
				(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $count, $depth,
				$roll.ToString('0.00', $invariant), $pitch.ToString('0.00', $invariant),
				$yaw.ToString('0.00', $invariant), $rc)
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
