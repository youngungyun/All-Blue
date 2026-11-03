# 로컬 개발용: SSE(/api/stream)에 연결해 받은 이벤트를 한 줄씩 보기 쉽게 출력한다. (Windows PowerShell)
# 데이터를 보내거나 저장하지 않고 받기만 한다.
#
# 출력 예
#   [connected] retry=3000ms
#   09:35:00.500  state        depth_m=2.35  rc=forward  q=(0.9987, 0.0123, -0.0241, 0.0432)
#   09:35:01.000  connection   disconnected
#   09:35:05.000  collection   #1523 sea_urchin depth_m=2.35 event_id=b7f1c2e0-...
#   09:35:06.000  ping                                   (-Ping일 때만)
# 맨 앞 시각은 이벤트 안의 시각(ts, changed_at, collected_at, server_time)이다.
#
# 사용법: .\stream-viewer.ps1 [-Ping]      (종료: Ctrl+C)
#   -Ping  2초마다 오는 ping도 출력한다 (기본: 숨김)
# 환경 변수(모두 선택):
#   BASE_URL(http://localhost:8080)
#
# 연결이 끊기면 브라우저처럼 3초 뒤 다시 연결한다.

param(
	[switch]$Ping
)

$ErrorActionPreference = 'Stop'

function Get-Setting([string]$Name, [string]$Default) {
	$value = [Environment]::GetEnvironmentVariable($Name)
	if ([string]::IsNullOrEmpty($value)) { $Default } else { $value }
}

$url = (Get-Setting 'BASE_URL' 'http://localhost:8080') + '/api/stream'
$reconnectSeconds = 3

# 데이터 JSON은 키가 겹치지 않는 평평한 구조라서 키 이름으로 값을 꺼낸다.
# ConvertFrom-Json은 PowerShell 7에서 시각 문자열을 DateTime으로 바꿔 버려서 쓰지 않는다.
function Get-Field([string]$Json, [string]$Key) {
	$match = [regex]::Match($Json, '"' + $Key + '":("[^"]*"|[^,}]*)')
	if (-not $match.Success) { return '' }
	$match.Groups[1].Value.Trim('"')
}

# 2026-10-19T09:35:00.500+09:00 -> 09:35:00.500
function Get-Clock([string]$Iso) {
	if ($Iso.Length -ge 23) { $Iso.Substring(11, 12) } else { $Iso }
}

function Write-Label([string]$Time, [string]$Name, [string]$Color) {
	Write-Host ('{0}  ' -f $Time) -NoNewline
	Write-Host ('{0,-12} ' -f $Name) -ForegroundColor $Color -NoNewline
}

function Show-Event([string]$Name, [string]$Data) {
	switch ($Name) {
		'ping' {
			if ($Ping) {
				Write-Label (Get-Clock (Get-Field $Data 'server_time')) 'ping' 'DarkGray'
				Write-Host ''
			}
		}
		'state' {
			$w = Get-Field $Data 'w'
			$q = if ($w -eq '') { 'null' } else {
				'({0}, {1}, {2}, {3})' -f $w, (Get-Field $Data 'x'), (Get-Field $Data 'y'), (Get-Field $Data 'z')
			}
			Write-Label (Get-Clock (Get-Field $Data 'ts')) 'state' 'Cyan'
			Write-Host ('depth_m={0}  rc={1}  q={2}' -f (Get-Field $Data 'depth_m'), (Get-Field $Data 'rc'), $q)
		}
		'connection' {
			$state = Get-Field $Data 'state'
			$color = switch ($state) {
				'normal' { 'Green' }
				'delayed' { 'Yellow' }
				'disconnected' { 'Red' }
				default { 'DarkGray' }
			}
			Write-Label (Get-Clock (Get-Field $Data 'changed_at')) 'connection' 'White'
			Write-Host $state -ForegroundColor $color
		}
		'collection' {
			Write-Label (Get-Clock (Get-Field $Data 'collected_at')) 'collection' 'Magenta'
			Write-Host ('#{0} {1} depth_m={2} event_id={3}' -f (Get-Field $Data 'id'), (Get-Field $Data 'species'),
				(Get-Field $Data 'depth_m'), (Get-Field $Data 'event_id'))
		}
		default {
			Write-Label '' $Name 'DarkGray'
			Write-Host $Data
		}
	}
}

Add-Type -AssemblyName System.Net.Http
$client = [System.Net.Http.HttpClient]::new()
# SSE 응답은 끝나지 않으므로 전체 요청 시간 제한을 끈다.
$client.Timeout = [System.Threading.Timeout]::InfiniteTimeSpan

try {
	while ($true) {
		$response = $null
		$reader = $null
		try {
			Write-Host "Connecting to $url ..."
			$request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Get, $url)
			$request.Headers.Accept.ParseAdd('text/event-stream')
			# 헤더만 받으면 바로 돌아와 본문을 줄 단위로 읽는다.
			$response = $client.SendAsync($request,
				[System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
			$response.EnsureSuccessStatusCode() | Out-Null
			$reader = [System.IO.StreamReader]::new($response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())

			$eventName = ''
			$data = ''
			while ($null -ne ($line = $reader.ReadLine())) {
				if ($line.StartsWith('retry:')) {
					Write-Host ('[connected] retry={0}ms' -f $line.Substring(6)) -ForegroundColor Green
				} elseif ($line.StartsWith('event:')) {
					$eventName = $line.Substring(6)
				} elseif ($line.StartsWith('data:')) {
					$data = $line.Substring(5)
				} elseif ($line -eq '') {
					if ($eventName -ne '') { Show-Event $eventName $data }
					$eventName = ''
					$data = ''
				}
			}
		} catch {
			Write-Host ('Connection failed: {0}' -f $_.Exception.Message) -ForegroundColor DarkGray
		} finally {
			if ($reader) { $reader.Dispose() }
			if ($response) { $response.Dispose() }
		}
		Write-Host "Disconnected. Reconnecting in ${reconnectSeconds}s ... (Ctrl+C to stop)"
		Start-Sleep -Seconds $reconnectSeconds
	}
} finally {
	$client.Dispose()
}
