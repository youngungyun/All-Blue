## 로봇 - 서버간 통신 명세서 (MQTT)

- 로봇은 오직 발행(publish)만 한다. 서버가 로봇에게 보내는 데이터는 없다.

- 페이로드는 JSON 형식으로, UTF-8로 인코딩하여 전송한다.

- 필드 명은 snake_case 형식을 따른다.

### 1. 접속 정보

| 항목 | 로봇 | 서버 |
| --- | --- | --- |
| 프로토콜 | MQTT 5.0 | MQTT 5.0 |
| 주소 | `mqtts://k15c102.p.ssafy.io:1883` | 동일 |
| Client ID | `allblue-robot-01` (고정) | `allblue-server` (고정) |
| 인증 | `username: robot`<br>`password: robot` | `username: server`<br>`password: server` |
| Clean Start | false | false |
| Session Expiry Interval | 3600초 (1시간) | 86400초 (1일) |
| Keep Alive | 10초 | 30초 |
| 구독 (Subscribe) | 없음 | robot/# |
| QoS | 0 ~ 1 | 1 |

---

### 2. 토픽 목록

| 토픽 | 주기 | QoS | Retain | 용도 |
| --- | --- | --- | --- | --- |
| `robot/heartbeat`  | 1초 (1000ms) | 0 | false | 로봇과 서버 간 연결 상태 판단 |
| `robot/state`  | 0.5초 (500ms) | 0 | false | 수심, 쿼터니언, RC  |
| `robot/collection`  | 수거 시마다 | 1 | false | 수거 기록 |

- heartbeat과 state는 주기적으로 전송하므로 QoS를 0으로 하여 재전송하지 않음.

- collection은 QoS를 1로 하여 누락을 방지. 중복 전송 시 서버에서 `event_id` 로 걸러냄.

---

### 3. 토픽별 메시지 상세

#### `robot/heartbeat`

- 로봇과 서버 간 연결 상태를 판단하기 위한 신호. 1초(1000ms)마다 전송.

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `ts` | 정수 | 전송 당시 로봇의 에포크 밀리초 |

```json
{
	"ts": 1760834100000
}
```

#### `robot/state`

- 로봇의 현재 상태(수심, 쿼터니언, RC 명령). 0.5초(500ms)마다 전송.

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `ts` | 정수 | 전송 당시 로봇의 에포크 밀리초 |
| `depth_m` | 실수 또는 `null` | 당시 로봇의 수심(미터) |
| `q` | 객체 | 쿼터니언 w, x, y, z 값을 가지는 객체. 각 필드는 실수 |
| `rc` | 문자열 | 현재 RC 명령 |

```json
{
	"ts": 1760834100000,
	"depth_m": 2.35,
	"q": {
		"w": 0.9987,
		"x": 0.0123,
		"y": -0.0241,
		"z": 0.0432
	},
	"rc": "forward"
}
```

#### `robot/collection`

- 수거 이벤트 발생 시 전송

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| event_id | 문자열 (UUID) | 수거 시 로봇이 생성 |
| ts | 정수 | 전송 당시 로봇의 에포크 밀리초 |
| species | 문자열 | “starfish” 또는 “sea_urchin” |
| depth_m | 실수 | 수거 당시 로봇의 수심(미터) |

## **!!! 주의 !!!**

- 수거 이미지 구현 시, 이미지 파일의 크기가 크기 때문에 MQTT가 아닌 별도의 HTTPS 엔드포인트를 이용한다.

- MQTT 전송과 동시에, 순서 상관없이 비동기적으로 전송한다.

| 엔드포인트 | 메서드 | 요청 형식 | 응답  |
| --- | --- | --- | --- |
| `/api/robot/images` | `POST` | `Authorization: Bearer <ROBOT_API_KEY>`<br>`Content-Type: multipart/form-data`<br>`event_id`: `b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d`<br>`image`: JPEG | `200`: 이미지 수신 완료. 저장 여부는 응답하지 않음<br>`400`: 잘못된 요청<br>`401`: 인증 실패 |

- `ROBOT_API_KEY`는 다른 사용자의 무단 업로드 방지를 위해 사용하는 값으로, 추후에 서버 측에서 생성하여 로봇 개발 측에 전달 예정

## 서버 - 대시보드 간 API 명세서 (REST API)

### 1. 개요

| 항목 | 내용 |
| --- | --- |
| 기본 주소 | `https://<도메인>/api` |
| 인증 | 없음 (로그인 기능 없음) |
| 형식 | JSON, UTF-8 |
| 실시간 전송 | SSE 연결 1개 |
| 시간 형식 | 에포크 밀리초가 아닌 ISO 8601 KST 오프셋 사용 |

### 2. 에러 응답

- 에러 응답 형식은 RFC 9457 표준을 사용한다.

- 스프링 부트 서버는 해당 표준을 따르는 `ProblemDetails`를 사용한다.

```json
{
  "type": "https://example.com",
  "title": "Your request parameters did not validate.",
  "status": 400,
  "detail": "One or more fields failed validation. Please check the 'errors' property for details.",
  "instance": "/api/v1/users/register",
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `type` | 문자열 | 에러를 식별하는 고유 URI (기본 `about:blank` ) |
| `title` | 문자열 | 에러에 대한 짧은 요약 |
| `status`  | 정수 | HTTP 상태 코드 |
| `detail`  | 문자열 | 에러에 대한 자세한 설명 |
| `instance`  | 문자열 | 에러가 발생한 구체적인 URI |
| 그 외  |  | 커스텀 필드 사용 가능 |

---

### 3. REST API 명세서

#### 3-1. 현재 로봇 연결 상태 - `GET /api/connections/current`

- 메인 페이지 진입 시 한 번만 호출.

- 이후 연결 상태는 SSE로 받음

```json
{"state": "normal"}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `state`  | 문자열 | “normal”, “delayed”, “disconnected” |

#### 3-2. 현재 로봇 상태 - `GET /api/robots/state`

- 메인 페이지 진입 시 한 번만 호출

- 이후 상태는 SSE로 받음

```json
{"ts": "2026-10-19T09:35:00.000+09:00", "depth_m": 2.35, "q": {"w": 0.9987, "x": 0.0123, "y": -0.0241, "z": 0.0432}, "rc": "stop"}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `ts` | 문자열 (ISO 8601) | 로봇 측정 시간 |
| `depth_m` | 실수 | 수심(m) |
| `q` | 객체 | 쿼터니언 |
| `q.w` , `q.x`, `q.y`, `q.z` | 실수 | 쿼터니언 성분 |
| `rc` | 문자열 | RC 명령 |

#### 3-3. 수거 요약 `GET /api/collections/summary`

```json
{
  "today": {"starfish": 12, "sea_urchin": 5, "total": 17},
  "this_week": {"starfish": 58, "sea_urchin": 21, "total": 79}
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `today` | 객체 | 오늘(KST 00:00:00) 수거 수 |
| `this_week` | 객체 | 이번 주(KST 월요일 00:00:00부터) 수거 수 |
| `*.starfish` | 정수 | 불가사리 수 |
| `*.sea_urchin` | 정수 | 성게 수 |
| `*.total` | 정수 | 합계 |

#### 3-4. 수거 기록 목록 `GET /api/collections`

요청 파라미터

| 파라미터 | 필수 | 설명 |
| --- | --- | --- |
| `from` , `to` | X | 수거 시각 범위(ISO 8601). 없으면 전체 |
| `species` | X | “starfish” 또는 “sea_urchin”, 없으면 전체 |
| `sort` | X | 정렬 기준, “collected_at” 또는 “depth_m”, 기본 “collected_at” |
| `order` | X | “asc” 또는 “desc”, 기본 “desc” |
| `cursor` | X | 이전 응답의 next_cursor, 없으면 첫 페이지 |
| `limit` | O | 한 페이지당 목록 수 |

- 정렬 기준 값이 같으면 `id`  정렬

- 정렬 기준 변경 시 첫 페이지부터 다시 요청

- `next_cursor`는 id와 정렬 기준, 정렬 조건을 base64로 인코딩한 값. 프론트는 이 값을 알 필요 없이 그대로 전달하면 된다.

```json
{
  "items": [
    {"id": 1523, "event_id": "b7f1c2e0-…", "collected_at": "2026-10-19T09:35:00.000+09:00", "species": "starfish", "depth_m": 2.35},
    {"id": 1522, "event_id": "a1c9…", "collected_at": "2026-10-19T09:35:30.000+09:00", "species": "sea_urchin", "depth_m": null}
  ],
  "next_cursor": "MTc2MDgzMzkyMDAwMDoxNTIy"
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `items[]`  | 배열 | 수거 기록 목록 |
| `items[].id` | 정수 | 수거 기록 ID |
| `items[].event_id` | 문자열(UUID) | 로봇이 생성한 수거 이벤트 ID |
| `items[].collected_at` | 문자열 (ISO 8601) | 수거 시각 |
| `items[].species` | 문자열 | 수거한 종 |
| `items[].depth_m` | 실수 | 수거한 수심 |
| `next_cursor` | 문자열 또는 `null` | 다음 페이지의 커서. 마지막 페이지면 `null` |

#### 3-5. 수거 기록 상세 `GET /api/collections/{id}`

```json
{"id": 1523, "event_id": "b7f1c2e0-…", "collected_at": "2026-10-19T09:35:00.000+09:00", "received_at": "2026-10-19T09:35:00.180+09:00", "species": "starfish", "depth_m": 2.35, "image_url": "https://…"}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `id` | 정수 | 수거 기록 ID |
| `event_id` | 문자열(UUID) | 로봇이 생성한 수거 이벤트ID  |
| `collected_at` | 문자열 (ISO 8601) | 수거 시각 |
| `received_at` | 문자열 (ISO 8601) | 서버 수신 시각 |
| `species` | 문자열 | 수거한 종 |
| `depth_m` | 실수 | 수거한 수심 |
| `image_url` | 문자열 | 수거 이미지 URL |

#### 3-6. 수거 기록 내보내기 `GET /api/collections/export`

- 전체 수거 기록을 CSV 파일로 응답한다.

#### 3-7. 수거 추이 `GET /api/stats/trend`

- 기록이 없는 날은 0으로 채워서 보낸다.

파라미터

| 파라미터 | 필수 | 설명 |
| --- | --- | --- |
| range | O | “7d” 또는 “30d” |

```json
{
  "range": "7d",
  "days": [
    {"date": "2026-10-15", "starfish": 8, "sea_urchin": 3},
    {"date": "2026-10-16", "starfish": 0, "sea_urchin": 0}
  ]
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `range` | 문자열 | 요청한 범위 |
| `days` | 배열 | 날짜별 통계 배열 |
| `days[].date` | 문자열 | 날짜 (YYYY-MM-DD) |
| `days[].starfish` | 정수 | 그날 불가사리 수 |
| `days[].sea_urchin` | 정수 | 그날 성게 수 |

#### 3-8. 수거 히트맵 `GET /api/stats/heatmap`

- X축은 시간대 (0시 ~ 23시), Y축은 날짜

- 시간 지나지 않은 시간대는 null을 응답

파라미터

| 파라미터 | 필수 | 설명 |
| --- | --- | --- |
| `range` | O | “7d” 또는 “30d” |
| `species` | X | 조회할 종. 없으면 전체 종 |

```json
{
  "range": "7d",
  "rows": [
    {"date": "2026-10-15", "counts": [0,0,0,0,0,0,0,0,1,4,2,0,0,0,0,0,0,0,0,0,0,0,0,0]},
    {"date": "2026-10-16", "counts": [0,0,0,0,0,0,0,0,0,3,5,1,0,0,0,0,0,0,0,0,0,0,0,0]},
    {"date": "2026-10-21", "counts": [0,0,0,0,0,0,0,0,2,1,0,1,0,0,null,null,null,null,null,null,null,null,null,null]}
  ]
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `range` | 문자열 | 요청한 범위 |
| `rows` | 배열 | 날짜별 행. 오름차순. |
| `rows[].date` | 문자열 | 날짜 (YYYY-MM-DD) |
| `rows[].counts` | 정수 또는 `null`의 배열 | 각 시간대별 수거 수 (0 ~ 23시) |

#### 3-9. 연결 상태 요약 `GET /api/connections/summary`

- 최근 24시간 기준

```json
{
  "uptime_ratio": 0.99986,
  "disconnect_count": 1,
  "avg_disconnect_ms": 12000,
  "max_disconnect_ms": 12000,
  "last_disconnect": {"started_at": "2026-10-19T09:35:00.000+09:00", "ongoing": false}
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `uptime_ratio`  | 실수 | 가동률 (0 ~ 1) |
| `disconnect_count` | 정수 | 24시간 내에 연결 끊김 횟수 |
| `avg_disconnect_ms` | 정수 | 평균 끊김 시간 길이 |
| `max_disconnect_ms` | 정수 | 최장 끊김 시간 길이 |
| `last_disconnect` | 객체 | 가장 최근 끊김 |
| `last_disconnect.started_at` | 문자열 (ISO 8601) | 끊김 시작 시간 |
| `last_disconnect.ongoing` | 불리언 | 현재 끊김 여부 |

#### 3-10. 연결 상태 타임라인 `GET /api/connections/timeline`

- 최근 24시간 기준

```json
{
  "window_start": "2026-10-18T09:35:02.000+09:00",
  "window_end": "2026-10-19T09:35:02.000+09:00",
  "segments": [
    {"state": "normal",       "start": "2026-10-18T09:35:02.000+09:00", "end": "2026-10-19T08:55:58.000+09:00"},
    {"state": "delayed",      "start": "2026-10-19T08:55:58.000+09:00", "end": "2026-10-19T08:56:00.000+09:00"},
    {"state": "disconnected", "start": "2026-10-19T08:56:00.000+09:00", "end": "2026-10-19T08:58:10.000+09:00"},
    {"state": "normal",       "start": "2026-10-19T08:58:10.000+09:00", "end": null}
  ]
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `window_start` | 문자열 (ISO 8601) | 타임라인 시작 시간 |
| `window_end` | 문자열 (ISO 8601) | 타임라인 끝 시간 |
| `segments` | 배열 | 상태 구간 목록 |
| `segments[].state` | 문자열 | “normal”, “delayed”, “disconnected”, “unknown” |
| `segments[].start` |  | 구간 시작 시간 |
| `segments[].end` | 문자열 (ISO 8601) 또는 `null` | 구간 끝 시간 (진행 중이면 `null`) |

#### 3-11. 로봇 상태 리플레이 `GET /api/robots/replay`

- 최근 1시간 고정

```json
{
  "from": "2026-10-19T09:35:00.000+09:00",
  "to": "2026-10-19T09:35:00.000+09:00",
  "samples": [
    {"ts": "2026-10-19T09:35:00.000+09:00", "depth_m": 2.10, "q": {"w": 0.99, "x": 0.01, "y": -0.02, "z": 0.10}, "rc": "stop"},
    {"ts": "2026-10-19T09:35:30.000+09:00", "depth_m": 2.11, "q": null, "rc": "forward"}
  ]
}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `from` , `to` | 문자열 (ISO 8601) | 리플레이 조회 구간의 시작과 끝 |
| `samples` | 배열 | 로봇 상태. 시간 오름차순 |
| `samples[].ts` | 문자열 (ISO 8601) | 측정 시간 |
| `samples[].depth_m` | 실수 | 수심 |
| `samples[].q` | 객체 | 쿼터니언 값 |
| `samples[].rc` | 문자열 | RC 명령 |

### 4. SSE

- 실시간으로 데이터를 대시보드에 업데이트하기 위해 사용

#### 4-1. 연결

```bash
GET /api/stream
Accept: text/event-stream
```

- 브라우저 당 연결 1개만 연결

- `retry: 3000` 으로 설정. `Last-Event-ID`는 미사용

#### 4-2. 이벤트 목록

| 이벤트 | 발생 시점 | 주기 |
| --- | --- | --- |
| `state` | 로봇 상태 수신 | 0.5초(500ms) |
| `connection` | 로봇 연결 상태 변경 | 변경 시 |
| `collection` | 수거 기록 새로 저장 | 수거 시 |
| `ping` | 서버 연결 상태 확인 | 2초(2000ms) |

#### 4-2-1. `state`

```json
event: state
data: {"ts": "2026-10-19T09:35:00.000+09:00", "depth_m": 2.35, "q": {"w": 0.9987, "x": 0.0123, "y": -0.0241, "z": 0.0432}, "rc": "forward"}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `ts` | 문자열 (ISO 8601) | 로봇 측정 시간 |
| `depth_m` | 실수 | 수심 |
| `q` | 객체 | 쿼터니언 값 |
| `rc` | 문자열 | RC 명령 |

#### 4-2-2. `connection`

```json
event: connection
data: {"state": "disconnected", "changed_at": "2026-10-19T09:35:00.000+09:00"}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `state` | 문자열 | 변경된 상태 |
| `changed_at` | 문자열 (ISO 8601) | 변경된 시각 |

#### 4-2-3. `collection`

```json
event: collection
data: {"id": 1523, "collected_at": "2026-10-19T09:35:00.000+09:00", "species": "starfish", "depth_m": 2.35}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `id` | 정수 | 수거 기록 ID |
| `collected_at` | 문자열 (ISO 8601) | 수거 시각 |
| `species` | 문자열 | 수거 종 |
| `depth_m` | 실수 | 수거 수심 |

#### 4-2-4. `ping`

```json
event: ping
data: {"server_time": "2026-10-19T09:35:00.000+09:00"}
```

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `server_time` | 문자열 (ISO 8601) | 서버 시간 |

## 카메라 영상 실시간 스트리밍 명세서 (RTSP / WebRTC)

### 1. 구성

| 구간 | 프로토콜 | 방향 |
| --- | --- | --- |
| 로봇 → 미디어 서버 | RTSP over TCP | 로봇이 서버로 **송출(publish)** |
| 미디어 서버 → 대시보드 | WebRTC (WHEP) | 브라우저가 서버에서 **재생(read)** |

- 브라우저는 RTSP를 재생할 수 없기 때문에 WebRTC로 변환하여 전송

- 영상 저장 없이 실시간 스트리밍만 함

### 2. 접속 정보

#### 미디어 서버 접속 정보

| 항목 | 값 |
| --- | --- |
| 도메인 | `stream.<도메인>` (예시, 미정) |
| 스트림 경로 | `robot-cam` |

#### 포트

| 포트 | 프로토콜 | 용도 | 허용 대상 |
| --- | --- | --- | --- |
| 8554 | TCP | RTSP 송출 (로봇) | 로봇 |
| 8889 | TCP | WebRTC 연결 요청 | 전체 |
| 8189 | UDP | WebRTC 연결 전송 | 전체 |

### 3. 로봇 → 미디어 서버 (송출)

#### 3-1. 송출 주소와 인증

```json
rtsp://<송출 계정>:<비밀번호>@stream.<도메인>:8554/robot-cam
```

- 전송 방식은 TCP 고정(패킷 손실 방지를 위해)

- 송출 계정은 `robot-cam`으로 송출 가능한 계정

#### 3-2. 영상 규격

| 항목 | 값 | 뜻 | 이유 |
| --- | --- | --- | --- |
| 코덱 | H.264 | 영상 압축 방식 | 브라우저와 WebRTC가 공통으로 지원하며, Jetson에 인코더가 있음 |
| 프로파일 | Baseline | H.264 안에서 쓸 기능의 범위 | 어떤 브라우저에서든 재생 가능 |
| B-프레임 | 사용 안 함 | 앞뒤 프레임을 모두 참고하는 압축 프레임 | WebRTC가 지원하지 않으며 뒤 프레임을 참고하기 떄문에 지연 발생 |
| 해상도 | 1280 x 720 | 가로 x 세로 픽셀 수 | 무선 대역폭과 화질의 균형 |
| 프레임레이트 | 30fps | 초당 장면 수 |  |
| 비트레이트 | 2Mbps, CBR | 초당 보내는 데이터 양. CBR는 항상 일정하게 유지 | 무선 구간 대역폭에 맞춰 조정 |
| 키프레임 | 1초 | 완전한 한 장을 몇 초마다 넣을지 |  |
| SPS/PPS | 키프레임마다 포함 | 디코더 영상을 해석하는데 필요한 설정 정보 | 중간에 접속한 브라우저도 바로 디코딩 가능 |

### 확인이 필요한 사항

- 현재 로봇 → 미디어 서버 전송에 RTSP + TCP를 사용하기로 계획했는데, TCP 특성상 지연 발생할 여지가 있음

- 찾아보다가 UDP 기반 SRT라는 프로토콜을 발견

- 다만 현재 우리가 사용할 Jetson Nano는 SRT를 직접 지원하지 않음

- 인코더에 따로 설정을 하거나 플러그인 빌드가 필요

- 우선 RTSP/TCP로 구현한 후 지연이 유의미하게 발생하면 RTSP/UDP나 SRT로 변경 고려