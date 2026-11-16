# ALL Blue Backend

ALL Blue 모니터링 대시보드 백엔드 서버입니다.

- Java 25, Spring Boot 4.1, Gradle 9.8
- PostgreSQL 18 + Flyway, MQTT(Mosquitto, Paho v5), S3(Spring Cloud AWS)
- 관측: Spring Boot Actuator + Prometheus
- API 문서: springdoc-openapi(Swagger UI)
- SQL 로그: p6spy (로컬 개발 전용), 부하 테스트: k6

## 실행 방법

### 사전 준비

- JDK 25
- Docker, Docker Compose

### 로컬 실행

```bash
# 1. 환경 변수 파일 생성 (최초 1회)
cp .env.example .env

# 2. 인프라 컨테이너 실행 (PostgreSQL, Mosquitto, MediaMTX)
docker compose up -d

# 3. 애플리케이션 실행 (local 프로필)
./gradlew bootRun
```

> `docker-compose.yaml`은 **로컬 실행 전용**입니다. 서버(develop, main)는 이 파일을 쓰지 않습니다.
> 서버에서는 DB는 RDS, MQTT는 서버의 공유 `mosquitto` 컨테이너, 영상은 별도 EC2의 MediaMTX(`infra/mediamtx/`)를 사용합니다.

- 서버: http://localhost:8080
- Swagger UI: http://localhost:8080/swagger-ui.html (local, dev 프로필에서만 활성화)
- Health: http://localhost:8080/actuator/health
- Prometheus 메트릭: http://localhost:8080/actuator/prometheus

`application-local.yaml`의 모든 값에는 기본값이 있어서 `.env` 없이도 실행됩니다.
IntelliJ에서 실행할 때는 `.env`가 자동으로 로드되지 않으니, 필요하면 Run Configuration에 환경 변수를 등록하세요.

### 카메라 영상 테스트

로컬 MediaMTX(`allblue-mediamtx`)는 인증 없이 송출과 재생이 가능합니다. 로봇 대신 테스트 영상을 `robot-front` 경로로 보냅니다(`ffmpeg` 필요).

```bash
ffmpeg -re -f lavfi -i testsrc=size=1280x720:rate=30 -c:v libx264 -profile:v baseline -bf 0 -g 30 -b:v 2M -pix_fmt yuv420p -f rtsp -rtsp_transport tcp rtsp://127.0.0.1:8554/robot-front
```

- 송출 주소는 `localhost`가 아니라 **`127.0.0.1`**로 씁니다. Windows에서 `localhost`가 IPv6(`::1`)로 먼저 해석되는데 컨테이너 포트는 IPv4(`127.0.0.1`)에만 열려 있어서, `ffmpeg`가 연결하지 못하고 멈춥니다.

- 재생 확인: 브라우저에서 `http://localhost:8889/robot-front/`
- 프론트엔드의 `VITE_MEDIA_BASE_URL` 기본값(`http://localhost:8889`)이 이 서버를 가리킵니다.

### 로봇 heartbeat 테스트

로봇 대신 `robot/heartbeat` 토픽에 heartbeat를 무한히 발행하는 스크립트입니다. 연결 상태(NORMAL, DELAYED, DISCONNECTED) 전이를 로컬에서 확인할 때 씁니다. 로컬 Mosquitto(`docker compose up -d`)가 떠 있어야 합니다.

```bash
# macOS, Linux
./scripts/heartbeat/heartbeat-publisher.sh
```

```powershell
# Windows (PowerShell)
.\scripts\heartbeat\heartbeat-publisher.ps1
```

- 종료는 `Ctrl+C`입니다.
- 주기는 기본 1초이고, 매번 3% 확률로 0.4~8초 사이의 임의 주기를 씁니다. 비율은 `RANDOM_RATE=50 ./...sh` 또는 `-RandomRate 50`으로 바꿉니다(`100`이면 항상 임의 주기).
- 발행할 때마다 `[시각] sent #N, period=… ms`를 출력합니다. `period`는 이번 메시지 뒤에 기다리는 시간입니다.
- 페이로드는 `{"tc": <로봇 기준 에포크 밀리초>}`입니다.
- 접속 정보는 로컬 기본값(`localhost:1883`, `allblue`/`allblue`)이며 `MQTT_HOST`, `MQTT_PORT`, `MQTT_USERNAME`, `MQTT_PASSWORD`, `MQTT_TOPIC` 환경 변수로 바꿉니다.
- 호스트에 `mosquitto_pub`가 있으면 그것을, 없으면 `allblue-mosquitto` 컨테이너 안의 `mosquitto_pub`를 씁니다.

### 수거 이벤트 테스트

로봇 대신 `robot/collection` 토픽에 임의의 수거 이벤트를 무한히 발행하는 스크립트입니다. 수거 기록 저장과 목록·요약 조회를 로컬에서 확인할 때 씁니다. 로컬 Mosquitto(`docker compose up -d`)가 떠 있어야 합니다.

```bash
# macOS, Linux
./scripts/collection/collection-publisher.sh
```

```powershell
# Windows (PowerShell)
.\scripts\collection\collection-publisher.ps1
```

- 종료는 `Ctrl+C`입니다.
- 주기는 30초입니다. `PERIOD_SECONDS=1 ./...sh` 또는 `-PeriodSeconds 1`로 바꿉니다.
- 페이로드는 `{"event_id": <매번 새 UUID>, "ts": <발행 시각 에포크 밀리초>, "species": "starfish" | "sea_urchin", "depth_m": <1.000~20.000>}`입니다. 종과 수심은 매번 임의로 고릅니다.
- 발행할 때마다 `[시각] sent #N, event_id=…, species=…, depth_m=…`를 출력합니다.
- 이미지는 보내지 않으므로 상세 조회의 `front_image_url`, `bottom_image_url`은 `null`입니다.
- 접속 정보와 mosquitto_pub 선택 방식은 heartbeat 스크립트와 같습니다. 토픽 기본값만 `robot/collection`입니다.

### 로봇 상태 테스트

로봇 대신 `robot/state` 토픽에 임의의 로봇 상태를 0.5초마다 무한히 발행하는 스크립트입니다. 로봇 상태 저장과 리플레이 조회(`/api/robots/replay`)를 로컬에서 확인할 때 씁니다. 로컬 Mosquitto(`docker compose up -d`)가 떠 있어야 합니다.

```bash
# macOS, Linux
./scripts/state/state-publisher.sh
```

```powershell
# Windows (PowerShell)
.\scripts\state\state-publisher.ps1
```

- 종료는 `Ctrl+C`입니다.
- 주기는 0.5초입니다. `PERIOD_SECONDS=1 ./...sh` 또는 `-PeriodSeconds 1`로 바꿉니다.
- 페이로드는 `{"ts": <발행 시각 에포크 밀리초>, "depth_m": <1.000~20.000>, "angle": {"roll", "pitch", "yaw"}, "rc": <RC 명령>}`입니다.
  - `depth_m`은 매번 ±0.05 m씩 움직입니다. `angle`은 도 단위(-180~180)이고, 각속도(축별 ±45도/초)를 조금씩 바꾸며 자세를 이어 돌려 리플레이에서 이어지는 값으로 보입니다.
  - `rc`는 `forward`, `backward`, `left`, `right`, `up`, `down`, `stop`, `no_signal` 중 하나이고 5번에 1번꼴로 바뀝니다.
  - `SENSOR_FAIL_PERCENT`(기본 2, PowerShell은 `-SensorFailPercent`)% 확률로 `angle`과 `depth_m`을 각각 `null`로 보냅니다.
- 메시지가 많아 20건(10초)마다 한 번 `[시각] sent #N, depth_m=…, angle=(roll, pitch, yaw), rc=…`를 출력합니다.
- 접속 정보와 mosquitto_pub 선택 방식은 heartbeat 스크립트와 같습니다. 토픽 기본값만 `robot/state`입니다.

### 로봇 시뮬레이터 (전체 발행)

위의 heartbeat, 로봇 상태, 수거 이벤트 발행기를 한꺼번에 실행합니다. 로봇 한 대가 붙어 있는 것처럼 대시보드 전체(연결 상태, 실시간 상태, 수거 기록)를 확인할 때 씁니다. 로컬 Mosquitto(`docker compose up -d`)가 떠 있어야 합니다.

```bash
# macOS, Linux
./scripts/robot/robot-simulator.sh
```

```powershell
# Windows (PowerShell)
.\scripts\robot\robot-simulator.ps1
```

- 종료는 `Ctrl+C`이며, 모든 발행기가 함께 멈춥니다.
- 로그는 줄마다 `[heartbeat]`, `[state]`, `[collection]`이 붙어 섞여도 구분됩니다.
- 발행기를 빼려면 `HEARTBEAT=0`, `STATE=0`, `COLLECTION=0`(PowerShell은 `-NoHeartbeat`, `-NoState`, `-NoCollection`)을 줍니다.
- 발행기마다 같은 이름의 환경 변수(`MQTT_TOPIC`, `PERIOD_SECONDS`)를 쓰므로, 시뮬레이터에서는 발행기별 이름으로 따로 받습니다. 토픽은 각 발행기의 기본값을 씁니다.

| 환경 변수 (PowerShell 인자) | 기본값 | 넘기는 곳 |
|---|---|---|
| `HEARTBEAT_RANDOM_RATE` (`-HeartbeatRandomRate`) | 3 | heartbeat의 `RANDOM_RATE` |
| `STATE_PERIOD_SECONDS` (`-StatePeriodSeconds`) | 0.5 | 로봇 상태의 `PERIOD_SECONDS` |
| `STATE_SENSOR_FAIL_PERCENT` (`-StateSensorFailPercent`) | 2 | 로봇 상태의 `SENSOR_FAIL_PERCENT` |
| `COLLECTION_PERIOD_SECONDS` (`-CollectionPeriodSeconds`) | 30 | 수거 이벤트의 `PERIOD_SECONDS` |
| `MQTT_HOST`, `MQTT_PORT`, `MQTT_USERNAME`, `MQTT_PASSWORD` | 로컬 기본값 | 모든 발행기에 그대로 |

### 시연용 목 데이터 (관리자 화면)

시연 중 로봇이 동작하지 않을 때, 대시보드의 `/mock` 화면에서 버튼 하나로 로봇 대신 데이터를 흘려 보냅니다. 위의 스크립트와 달리 MQTT를 거치지 않고 서버 안에서 저장 서비스를 직접 부릅니다(develop·main 서버가 브로커를 같이 쓰기 때문). 저장, 연결 상태 판정, SSE 전송은 실제 로봇 데이터와 같은 경로를 탑니다.

- heartbeat 1초, 로봇 상태 0.5초, 수거 기록은 고른 간격(빠르게 10초 / 보통 30초 / 느리게 1분)마다 만듭니다. 수거 이미지도 샘플 이미지(`src/main/resources/mock/images`)로 S3에 올립니다.
- 한 번에 하나만 실행됩니다. 실행 중에 다시 시작하면 새 간격으로 처음부터 다시 시작하고, 정지를 잊어도 `app.mock.max-duration`(기본 30분)이 지나면 멈춥니다.
- 모든 환경에서 항상 켜져 있고 인증이 없습니다. 주소를 아는 사람은 누구나 데이터를 넣을 수 있습니다.
- 목 데이터는 따로 표시하지 않으므로 실제 데이터와 같이 통계에 들어갑니다.
- API: `GET`(상태) / `POST`(시작, `{"collection_interval":"fast"}`) / `DELETE`(정지) `/api/admin/mock/simulation`

```bash
curl -H "Content-Type: application/json" -d '{"collection_interval":"fast"}'   http://localhost:8080/api/admin/mock/simulation
```

### 실시간 이벤트(SSE) 확인

`/api/stream`에 연결해 받은 SSE 이벤트를 한 줄씩 보기 쉽게 출력합니다. 데이터를 보내거나 저장하지 않고 받기만 하므로 언제 실행해도 됩니다. 서버가 떠 있어야 합니다.

```bash
# macOS, Linux
./scripts/stream/stream-viewer.sh          # ping 숨김
./scripts/stream/stream-viewer.sh --ping   # ping도 출력
```

```powershell
# Windows (PowerShell)
.\scripts\stream\stream-viewer.ps1
.\scripts\stream\stream-viewer.ps1 -Ping
```

```
[connected] retry=3000ms
09:35:00.500  state        depth_m=2.35  rc=forward  angle=(1.25, -2.80, 92.10)
09:35:01.000  connection   disconnected
09:35:05.000  collection   #1523 sea_urchin depth_m=2.35 event_id=b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d
09:35:06.000  ping
```

- 종료는 `Ctrl+C`입니다. 연결이 끊기면 브라우저처럼 3초 뒤 다시 연결합니다.
- 맨 앞 시각은 이벤트 안의 시각(`ts`, `changed_at`, `collected_at`, `server_time`)입니다.
- 연결 상태는 `normal` 초록, `delayed` 노랑, `disconnected` 빨강으로 표시합니다. 색을 끄려면 `NO_COLOR=1`을 줍니다(macOS, Linux).
- 대상 서버는 `BASE_URL`(기본 `http://localhost:8080`)로 바꿉니다.
- 이벤트를 만들려면 다른 터미널에서 [로봇 시뮬레이터](#로봇-시뮬레이터-전체-발행)를 실행합니다.

### 인프라 종료 및 초기화

```bash
docker compose down      # 컨테이너 종료 (데이터 유지)
docker compose down -v   # 컨테이너와 볼륨 삭제 (DB 데이터 초기화)
```

### Docker 이미지 빌드 및 실행

```bash
docker build -t allblue .
docker run -p 8080:8080 --env-file .env.prod allblue
```

- 이미지는 기본으로 `prod` 프로필을 사용합니다.
- develop 서버는 `prod,dev` 프로필로 실행합니다. `dev`는 값은 그대로 두고 Swagger UI와 `com.ssafy` debug 로그만 켭니다.
- `prod` 프로필은 환경 변수에 기본값이 없어서, 필수 값이 빠지면 기동 시 바로 실패합니다.
- 운영 값은 파일로 관리하지 않고 Jenkins Credentials에서 주입합니다.

## 환경 변수

| 변수 | 설명 | 로컬 기본값 | 운영 |
|---|---|---|---|
| `SPRING_PROFILES_ACTIVE` | 활성 프로필 | `local` | `prod` (이미지 기본값), develop 서버는 `prod,dev` |
| `DB_HOST` | PostgreSQL 호스트 | `localhost` | 필수 |
| `DB_PORT` | PostgreSQL 포트 | `5432` | 선택 (기본 `5432`) |
| `DB_NAME` | 데이터베이스 이름 | `allblue` | 필수 |
| `DB_USERNAME` | DB 계정 | `postgres` | 필수 |
| `DB_PASSWORD` | DB 비밀번호 | `postgres` | 필수 |
| `MQTT_BROKER_URL` | MQTT 브로커 주소 | `tcp://localhost:1883` | 필수 (서버: `tcp://mosquitto:1883`) |
| `MQTT_CLIENT_ID` | MQTT 클라이언트 ID | `allblue-backend-local` | 선택 (기본 `allblue-backend`) |
| `MQTT_USERNAME` | MQTT 계정 (로컬 Mosquitto가 기동 시 생성) | `allblue` | 필수 (서버: 공유 브로커의 계정) |
| `MQTT_PASSWORD` | MQTT 비밀번호 | `allblue` | 필수 |
| `AWS_REGION` | AWS 리전 | `ap-northeast-2` | 선택 (기본 `ap-northeast-2`) |
| `S3_ENDPOINT` | S3 엔드포인트 (에뮬레이터용) | 비어 있음 (AWS S3 사용) | 비워둠 (AWS S3 사용) |
| `S3_BUCKET` | 버킷 이름 | `allblue-s3-bucket` | 필수 |
| `S3_KEY_PREFIX` | 객체 키 접두사. 한 버킷을 환경별 폴더로 나눔 | `local` | 필수 (develop `dev`, main `prod`) |
| `S3_ACCESS_KEY` | 액세스 키 | `test` (S3 기능을 쓰려면 로컬용 키 필요) | 필수 |
| `S3_SECRET_KEY` | 시크릿 키 | `test` (S3 기능을 쓰려면 로컬용 키 필요) | 필수 |
| `S3_PATH_STYLE` | path-style 접근 여부 | `false` | `false` |

> 로컬에서도 실제 개발 버킷을 씁니다. `S3_KEY_PREFIX=local`(개인 폴더는 `local/<이름>`)로 서버의 `dev/`, `prod/`와 분리되고,
> 로컬용 IAM 키(`local/*`만 접근 가능)는 팀에서 전달받아 `.env`에 넣습니다. 키가 없어도 S3 호출 외의 기능은 동작합니다.

## 파일 트리

```
backend/allblue
├── build.gradle                  # 의존성, 품질 도구(Checkstyle, SpotBugs, JaCoCo) 설정
├── settings.gradle
├── gradlew, gradlew.bat, gradle/ # Gradle Wrapper
├── Dockerfile                    # 멀티 스테이지 빌드 (JDK로 빌드, JRE로 실행)
├── .dockerignore
├── docker-compose.yaml           # 로컬 실행 전용 인프라 (PostgreSQL 18 + Mosquitto + MediaMTX). 서버는 사용하지 않음
├── config/
│   ├── checkstyle/
│   │   ├── naver-checkstyle-rules.xml         # 네이버 코딩 컨벤션 규칙
│   │   └── naver-checkstyle-suppressions.xml  # 규칙 예외
│   └── spotbugs/
│       └── spotbugs-exclude.xml  # SpotBugs 예외 (Lombok 노출 경고, Q클래스, Application)
├── k6/                           # k6 성능 측정 시나리오 (테스트마다 하위 폴더)
│   ├── connections/              # 연결 상태 API 응답 속도 측정
│   │   ├── connections.js        # 측정 시나리오
│   │   ├── seed-connection-events.sql  # 측정용 connection_events 시드 (현재 시각 기준 24시간)
│   │   ├── run-connections.sh    # 시드 + 측정 + 리포트 저장 + 정리 (macOS, Linux)
│   │   ├── run-connections.ps1   # 시드 + 측정 + 리포트 저장 + 정리 (Windows PowerShell)
│   │   ├── compare-results.sh    # 저장된 결과 두 개 비교 (macOS, Linux)
│   │   ├── compare-results.ps1   # 저장된 결과 두 개 비교 (Windows PowerShell)
│   │   ├── compare-results.mjs   # 비교 로직 (위 두 래퍼가 호출, Node.js 18 이상)
│   │   └── results/              # 리포트 저장 위치 (gitignore, 실행하면 생김)
│   ├── collections/              # 수거 기록 API(목록, 요약, 추이, 히트맵) 응답 속도 측정
│   │   ├── collections.js        # 측정 시나리오
│   │   ├── seed-collections.sql  # 측정용 collections 시드 (현재 시각 기준 최근 N일)
│   │   ├── run-collections.sh    # 시드 + 측정 + 리포트 저장 + 정리 (macOS, Linux)
│   │   ├── run-collections.ps1   # 시드 + 측정 + 리포트 저장 + 정리 (Windows PowerShell)
│   │   └── results/              # 리포트 저장 위치 (gitignore, 실행하면 생김)
│   └── robots/                   # 로봇 상태 리플레이 API 응답 속도 측정
│       ├── robots.js             # 측정 시나리오
│       ├── seed-robot-states.sql # 측정용 robot_states 시드 (현재 시각 기준 최근 N시간, 0.5초 간격)
│       ├── run-robots.sh         # 시드 + 측정 + 리포트 저장 + 정리 (macOS, Linux)
│       ├── run-robots.ps1        # 시드 + 측정 + 리포트 저장 + 정리 (Windows PowerShell)
│       └── results/              # 리포트 저장 위치 (gitignore, 실행하면 생김)
├── scripts/                      # 로컬 개발·테스트용 스크립트 (목적별 하위 폴더, 서버에서는 사용하지 않음)
│   ├── collection/
│   │   ├── collection-publisher.sh  # robot/collection 임의 수거 이벤트 무한 발행 (macOS, Linux)
│   │   └── collection-publisher.ps1 # robot/collection 임의 수거 이벤트 무한 발행 (Windows PowerShell)
│   ├── heartbeat/
│   │   ├── heartbeat-publisher.sh   # robot/heartbeat 무한 발행 (macOS, Linux)
│   │   └── heartbeat-publisher.ps1  # robot/heartbeat 무한 발행 (Windows PowerShell)
│   ├── robot/
│   │   ├── robot-simulator.sh       # heartbeat, state, collection 발행기 한꺼번에 실행 (macOS, Linux)
│   │   └── robot-simulator.ps1      # heartbeat, state, collection 발행기 한꺼번에 실행 (Windows PowerShell)
│   ├── state/
│   │   ├── state-publisher.sh       # robot/state 임의 로봇 상태 0.5초 주기 무한 발행 (macOS, Linux)
│   │   └── state-publisher.ps1      # robot/state 임의 로봇 상태 0.5초 주기 무한 발행 (Windows PowerShell)
│   └── stream/
│       ├── stream-viewer.sh         # /api/stream SSE 이벤트를 보기 쉽게 출력, ping 선택 (macOS, Linux)
│       └── stream-viewer.ps1        # /api/stream SSE 이벤트를 보기 쉽게 출력, ping 선택 (Windows PowerShell)
├── .env.example                  # 환경 변수 목록 (커밋 대상)
├── .env                          # 로컬 환경 변수 (gitignore)
├── .editorconfig                 # 에디터 공통 포맷
├── .gitattributes                # 줄바꿈 규칙
└── src
    ├── main
    │   ├── java/com/ssafy/allblue
    │   │   └── AllblueApplication.java
    │   └── resources
    │       ├── application.yaml        # 공통 설정 (JPA, Flyway, Actuator)
    │       ├── application-local.yaml  # 로컬 프로필 (기본값 포함, p6spy 로그 형식)
    │       ├── application-prod.yaml   # 운영 프로필 (환경 변수 필수, Swagger 비활성화)
    │       ├── application-dev.yaml    # develop 서버용 (prod와 함께 사용, Swagger·debug 로그)
    │       └── db/migration
    │           └── V1__init.sql        # Flyway 초기 스키마
    └── test/java/com/ssafy/allblue
        └── AllblueApplicationTests.java
```

### DB 스키마 변경 규칙

- 스키마는 Flyway 마이그레이션으로만 변경합니다. JPA는 `ddl-auto: validate`라서 엔티티와 스키마가 다르면 기동에 실패합니다.
- 이미 적용된 마이그레이션 파일은 수정하지 않습니다. 변경이 필요하면 `V2__설명.sql`처럼 새 파일을 추가합니다.

## Gradle Task

실행과 빌드 작업입니다. 검사 작업은 아래 [검사](#검사) 절을 참고하세요.

| Task | 설명 | 결과물 |
|---|---|---|
| `./gradlew bootRun` | 애플리케이션 실행 (`local` 프로필) | - |
| `./gradlew compileJava` | 빠른 컴파일 확인 | - |
| `./gradlew bootJar` | 실행 가능한 JAR 생성 | `build/libs/` |

## 검사

| Task | 설명 | 리포트 |
|---|---|---|
| `./gradlew lint` | Checkstyle만 실행 (`checkstyleMain`과 같음). 네이버 컨벤션, 경고가 하나라도 있으면 실패합니다 (`maxWarnings = 0`). | `build/reports/checkstyle/main.html` |
| `./gradlew spotbugsMain` | 정적 분석으로 버그 패턴 검사 (effort `MAX`, 신뢰도 `MEDIUM` 이상). 발견되면 실패합니다. | `build/reports/spotbugs/main.html` |
| `./gradlew test` | 테스트 실행. 끝나면 `jacocoTestReport`가 자동 실행됩니다. | `build/reports/tests/test/index.html` |
| `./gradlew jacocoTestReport` | 테스트 커버리지 리포트 생성 (HTML, XML) | `build/reports/jacoco/test/html/index.html` |
| `./gradlew jacocoTestCoverageVerification` | 분기(branch) 커버리지가 50% 미만이면 실패합니다. | - |
| `./gradlew fullCheck` | 위 검사 전체 실행: 테스트, 커버리지 검증, Checkstyle, SpotBugs | 위 리포트 전체 |

- `fullCheck`는 Gradle 기본 작업 `check`와 같은 일을 합니다. `check`는 Gradle 생명주기 작업이라 이름을 바꿀 수 없고, `build`와 Jenkins MR CI가 `check`를 씁니다. 평소에는 `fullCheck`를 씁니다.
- Gradle은 작업 하나가 실패하면 나머지를 실행하지 않습니다. 실패해도 모든 검사 결과를 보려면 `--continue`를 붙입니다 (`./gradlew fullCheck --continue`).
- 테스트 코드에는 Checkstyle(`checkstyleTest`)과 SpotBugs(`spotbugsTest`)를 적용하지 않습니다.
- 통합 테스트는 Testcontainers가 PostgreSQL 컨테이너를 띄우므로 **Docker가 실행 중**이어야 합니다. `docker compose up -d`는 필요 없고, 로컬 DB와 데이터가 섞이지 않습니다.
- IntelliJ에서는 오른쪽 **Gradle** 창의 `allblue → Tasks → verification`에서 `lint`, `fullCheck`를 바로 실행할 수 있습니다.

### 언제 무엇을 돌리나

| 상황 | Task |
|---|---|
| 코드를 고친 직후 | `compileJava`, 형식이 신경 쓰이면 `lint` |
| 기능 하나를 마쳤을 때 | `test` |
| 커밋·MR 전, 작업 완료를 보고하기 전 | `fullCheck --continue`. 통과해야 MR CI도 통과합니다 |

### 커버리지 규칙

- 기준은 **분기(branch) 커버리지 50%**입니다. `if`, `switch`, 삼항 연산자, 반복문 조건처럼 갈림길의 양쪽을 테스트가 지났는지 봅니다. 분기가 없는 코드(getter, 생성자, 상수)는 계산에 들어가지 않습니다.
- `config`, `dto` 패키지, `*Application` 클래스, Lombok이 만든 코드는 측정에서 제외합니다. 그래서 이 패키지에 로직을 두지 않습니다.
- 기준을 맞추려고 의미 없는 테스트를 쓰지 않습니다. 로직이 없는 enum 상수, 단순 예외 클래스, record는 직접 테스트하지 않고, 그것을 쓰는 쪽(예: 예외 처리기 응답)의 테스트에서 함께 검증합니다.
- 기준을 낮추거나 측정 제외를 늘리는 것은 `build.gradle`의 품질 기준 변경이라 먼저 합의합니다.

## SQL 로그 (p6spy)

로컬 개발에서 실제로 실행된 SQL과 실행 시간을 로그로 확인합니다. N+1 쿼리나 느린 쿼리를 찾을 때 씁니다.

- `p6spy-spring-boot-starter` 2.0.x(Spring Boot 4 대응)를 `build.gradle`의 `developmentOnly`에 추가했습니다.
  - `bootRun`과 IDE 실행에는 포함됩니다.
  - `bootJar`(Docker 이미지, develop·main 서버)와 테스트에는 포함되지 않습니다.
- 추가 설정 없이 DataSource를 자동으로 감쌉니다. JDBC URL과 드라이버는 바꾸지 않습니다.
- 로그 형식은 `application-local.yaml`의 `decorator.datasource.p6spy`에서 정합니다. 실행하면 이런 줄이 `p6spy` 로거로 나옵니다.

```
p6spy : 3ms | statement | SELECT version()
```

- 앞의 숫자는 실행 시간(ms), 뒤는 한 줄로 합친 SQL입니다. 같은 SQL이 반복해서 찍히면 N+1을 의심합니다.
- 중복을 피하려고 `spring.jpa.show-sql`은 `false`로 둡니다. 다시 켜지 않습니다.
- 시작할 때 Flyway와 Hibernate 쿼리가 많이 찍히는 것은 정상입니다. 줄이려면 `decorator.datasource.p6spy.log-filter.pattern`에 정규식을 넣습니다.
- 로그만 끄려면 `decorator.datasource.p6spy.enable-logging: false`로 바꿉니다.
- Spring Boot 마이너 버전을 올릴 때는 이 starter가 계속 기동되는지 함께 확인합니다.

## 부하 테스트 (k6)

[k6](https://grafana.com/docs/k6/latest/)로 API의 응답 시간과 오류율을 확인합니다. 스크립트는 `k6/{테스트 이름}/` 폴더에 두고, 리포트도 그 폴더의 `results/`에 저장합니다.
이 프로젝트는 사용자가 많지 않은 관제 화면이라, 많은 사용자를 동시에 거는 부하보다 **사용자 1명이 같은 요청을 반복해서 평균·최대 응답 속도를 재는 성능 측정**을 중심으로 합니다. 현재 시나리오는 [연결 상태 API 응답 속도 측정](#연결-상태-api-응답-속도-측정)과 [수거 기록 API 응답 속도 측정](#수거-기록-api-응답-속도-측정)입니다.
k6는 프로젝트 의존성이 아니라 **컴퓨터에 따로 설치하는 도구**입니다. `./gradlew`로 설치되지 않습니다.
쿼리 확인부터 전후 비교까지의 절차는 [성능 측정 절차](docs/performance-measurement.md)를 참고합니다.

### 설치

| OS | 설치 방법 |
|---|---|
| macOS | `brew install k6` |
| Windows | `winget install k6 --source winget`. 또는 `choco install k6`, [MSI 설치 파일](https://dl.k6.io/msi/k6-latest-amd64.msi) |
| Linux (Debian, Ubuntu) | 아래 명령 |
| Linux (Fedora, RHEL 계열) | `sudo dnf install https://dl.k6.io/rpm/repo.rpm` 후 `sudo dnf install k6` |
| 모든 OS (설치 없이) | Docker로 실행. 아래 [Docker로 실행](#docker로-실행) 참고 |

Debian, Ubuntu:

```bash
curl -fsSL https://dl.k6.io/key.gpg | sudo gpg --dearmor -o /usr/share/keyrings/k6-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6
```

설치한 뒤 **새 터미널**을 열어 확인합니다. Windows는 새 터미널을 열어야 PATH가 갱신됩니다.

```bash
k6 version
```

그 밖의 방법(바이너리 직접 설치 등)은 [k6 설치 문서](https://grafana.com/docs/k6/latest/set-up/install-k6/)를 참고하세요.

### 실행 방법

k6는 떠 있는 서버에 요청을 보냅니다. 서버를 먼저 실행한 뒤 다른 터미널에서 `backend/allblue` 기준으로 실행합니다. `k6` 명령은 OS와 상관없이 같습니다. Windows에서 서버를 띄울 때는 `./gradlew` 대신 `gradlew.bat`을 씁니다.

```bash
# 터미널 1: 서버 실행 (로컬 실행 절 참고)
docker compose up -d
./gradlew bootRun

# 터미널 2: 시나리오 직접 실행 (k6/<테스트>/<이름>.js)
k6 run k6/<테스트>/<이름>.js
```

| 옵션 | 설명 |
|---|---|
| `-e BASE_URL=http://localhost:8080` | 대상 서버 주소. 기본값은 `http://localhost:8080` |
| `--stage 3s:5,3s:5,1s:0` | 스크립트의 부하 단계 대신 짧은 단계로 실행. 스크립트가 도는지만 빠르게 확인할 때 씁니다. |

```bash
k6 run --stage 3s:5,3s:5,1s:0 k6/<테스트>/<이름>.js
```

#### Docker로 실행

k6를 설치하지 않고 `grafana/k6` 이미지로 실행합니다. 컨테이너 안에서 내 컴퓨터의 서버로 접속하므로 `localhost` 대신 `host.docker.internal`을 씁니다.

```bash
# macOS, Linux (Docker Desktop)
docker run --rm -i -e BASE_URL=http://host.docker.internal:8080 grafana/k6 run - < k6/<테스트>/<이름>.js
```

```powershell
# Windows (PowerShell)
Get-Content k6/<테스트>/<이름>.js | docker run --rm -i -e BASE_URL=http://host.docker.internal:8080 grafana/k6 run -
```

- Linux의 Docker Engine(Docker Desktop이 아닌 경우)은 `host.docker.internal`이 없어서 `--add-host=host.docker.internal:host-gateway`를 `docker run`에 추가합니다.

### 연결 상태 API 응답 속도 측정

`/api/connections/summary`, `/timeline`을 사용자 1명(VU 1)이 순서대로 반복 호출해 응답 시간(평균, 최소, 중앙값, p90, p95, 최대)을 잽니다. 두 API는 최근 6시간의 `connection_events`를 조회하므로 **이벤트 건수에 따라 느려지는지** 보는 것이 목적입니다. (`/latest`는 화면 진입 시 첫 값만 받는 단순 조회라 측정하지 않습니다.)

연결 상태 API는 "현재 시각 기준 최근 6시간"을 조회하기 때문에 고정 날짜 데이터로는 측정할 수 없습니다. 그래서 래퍼 스크립트가 **실행할 때마다 `now()` 기준으로 시드를 새로 넣고** 바로 측정합니다. 시드는 최근 24시간에 고르게 퍼지므로 시드 건수의 약 1/4만 조회 범위에 들어갑니다. k6는 SQL을 실행할 수 없어서 시드는 래퍼가 `allblue-postgres` 컨테이너의 `psql`로 넣습니다.

#### 실행

사전 조건: k6 설치(v0.49 이상, 위 [설치](#설치)), `docker compose up -d`, 서버 실행(`./gradlew bootRun`). 서버와 같은 PC에서 `backend/allblue` 기준으로 실행합니다.
결과 비교(`compare-results`)를 쓰려면 **Node.js 18 이상**도 필요합니다(이 스크립트는 외부 패키지가 없고, 개발 PC에서는 Node.js 24 LTS로 확인했습니다). 측정 자체는 Node.js 없이 됩니다.

```bash
# macOS, Linux
./k6/connections/run-connections.sh [시드 이벤트 수=10000] [엔드포인트별 요청 횟수=100] [라벨]
./k6/connections/run-connections.sh 10000 100 before-index
```

```powershell
# Windows (PowerShell)
.\k6\connections\run-connections.ps1 -Count 10000 -Iterations 100 -Label before-index
```

| 인자 | 설명 |
|---|---|
| 시드 이벤트 수 (`-Count`) | 넣을 `connection_events` 건수. 100, 10000, 100000처럼 바꿔 가며 변화를 봅니다. |
| 요청 횟수 (`-Iterations`) | 엔드포인트별 측정 횟수. 평균·최대를 안정적으로 보려면 100 이상을 권장합니다. |
| 라벨 (`-Label`) | 리포트 파일명에 붙는 이름. 인덱스 추가 전후처럼 구분할 때 씁니다. |

| 환경 변수 | 설명 |
|---|---|
| `BASE_URL` | 대상 서버. 기본값 `http://localhost:8080` |
| `DB_USERNAME`, `DB_NAME` | 시드를 넣을 DB. 기본값 `postgres`, `allblue`(docker-compose 기본값) |
| `SKIP_SEED=1` | 시드를 넣지 않고 현재 DB 그대로 측정. 정리도 하지 않습니다. |
| `KEEP_DATA=1` | 측정이 끝나도 시드 데이터를 지우지 않습니다(DB에서 직접 확인할 때). |

- **시드 전과 측정 후에 로컬 DB의 `connection_events`를 비웁니다(`TRUNCATE`).** 기존 로컬 이벤트도 사라지므로 로컬 DB에만 실행하세요. 측정이 실패하거나 `Ctrl+C`로 중단돼도 정리는 실행됩니다.
- 측정 전에 예열 요청 10회(측정에서 제외)를 먼저 보내 JIT·커넥션 풀 영향을 줄입니다.
- 측정 중에 [heartbeat 발행기](#로봇-heartbeat-테스트)를 켜 두는 것을 권장합니다. heartbeat가 끊기면 서버가 DISCONNECTED 이벤트를 새로 쌓아 측정 조건이 달라집니다.
- 시드 시각이 현재 기준이므로 시드 직후에 측정해야 합니다. 래퍼는 항상 시드 직후에 k6를 실행합니다.
- 서버 응답 자체가 아니라 PC 사양과 그때의 부하에 크게 좌우됩니다. 절대 수치보다 **같은 PC에서 조건만 바꾼 전후 비교**에 씁니다.

#### 리포트

실행할 때마다 `k6/connections/results/`에 두 파일이 생깁니다. 파일명은 `connections-{시드 건수}ev-{날짜-시각}[-라벨]`입니다.

| 파일 | 내용 |
|---|---|
| `*.html` | k6 웹 대시보드 리포트. 브라우저로 열면 시간에 따른 응답 시간 그래프 등을 볼 수 있습니다. 측정이 짧아도 리포트가 생기도록 래퍼가 수집 간격을 1초(`K6_WEB_DASHBOARD_PERIOD=1s`)로 줄입니다. 1초도 안 걸린 측정은 데이터가 모자라 생기지 않을 수 있습니다. |
| `*.json` | 엔드포인트별 평균·최소·중앙값·p90·p95·최대 요약. 비교 스크립트의 입력입니다. |

- **`k6/connections/results/`는 `.gitignore`(`k6/*/results/`)에 등록되어 있어 git에 올라가지 않습니다.** 측정 값은 PC마다 다르므로 파일을 커밋하지 않습니다. 팀과 공유할 결과는 파일 대신 측정 조건(시드 건수, 요청 횟수, PC 사양)과 함께 수치를 MR이나 문서에 적습니다.
- 터미널에도 같은 요약 표와 threshold 통과 여부(`PASS`/`FAIL`)가 출력됩니다.

#### 전후 비교

두 결과의 평균·p95·최대를 나란히 비교합니다. **Node.js 18 이상이 필요**하며, 없거나 버전이 낮으면 스크립트가 알려 줍니다. 시드 건수가 다르면 경고가 나옵니다.

```bash
# macOS, Linux
./k6/connections/compare-results.sh k6/connections/results/<이전>.json k6/connections/results/<이후>.json
```

```powershell
# Windows (PowerShell)
.\k6\connections\compare-results.ps1 k6\connections\results\<이전>.json k6\connections\results\<이후>.json
```

- 인자를 생략하면 `k6/connections/results/`에서 가장 최근에 만든 결과 두 개를 (오래된 것 → 최신) 비교합니다.
- 비교 로직은 `k6/connections/compare-results.mjs`에 있고 두 스크립트는 이를 호출하는 래퍼입니다.

예를 들어 인덱스를 추가하기 전에 `before-index` 라벨로 한 번 측정해 두고, 추가한 뒤 같은 인자로 `after-index`를 측정해 비교합니다. 이전 결과 파일은 로컬에만 남으므로 비교 전에 지우지 마세요.

### 수거 기록 API 응답 속도 측정

`/api/collections`(목록), `/summary`(요약), `/trend`(추이), `/heatmap`(히트맵)을 사용자 1명(VU 1)이 순서대로 반복 호출해 응답 시간을 잽니다. **수거 기록 건수에 따라 느려지는지**, 그리고 `(collected_at, id)` 인덱스를 추가하기 전후로 얼마나 달라지는지 보는 것이 목적입니다.

| 측정 이름 | 요청 |
|---|---|
| `list` | 목록 첫 페이지 (기본 정렬 DESC) |
| `list_filtered` | 최근 7일 + `species=STARFISH` 필터 첫 페이지 |
| `list_deep` | 첫 페이지부터 `DEEP_PAGES`(기본 100) 페이지를 넘긴 뒤의 커서로 조회. 지금 쿼리는 `A < x or (A = x and B < y)` 형태라 인덱스가 있어도 깊을수록 읽고 버리는 행이 늘어납니다. |
| `summary` | 오늘·이번 주 요약 |
| `trend_7d` | 최근 7일 추이 |
| `trend_30d` | 최근 30일 추이 |
| `heatmap_30d` | 최근 30일 히트맵. 추이와 같은 쿼리를 쓰고 응답이 가장 큽니다. |

- 상세 조회(`/api/collections/{id}`)는 매번 S3를 호출해 응답 시간이 네트워크에 좌우되므로 측정하지 않습니다. 기본키 조회라 건수에 따른 변화도 거의 없습니다.
- 요약 API가 "오늘·이번 주(KST)"를 조회하므로, 래퍼가 **실행할 때마다 `now()` 기준으로 최근 `SEED_DAYS`(기본 30)일에 고르게 퍼진 시드를 새로 넣고** 바로 측정합니다. 이번 주 밖의 오래된 기록이 섞여 있어야 범위 조건과 인덱스의 효과가 드러납니다.
- `trend_30d`와 `heatmap_30d`는 `SEED_DAYS`가 30이면 시드 전체를 읽습니다. 범위 조건과 인덱스의 효과를 보려면 `SEED_DAYS=90`처럼 30일보다 길게 시드합니다.
- 시드는 종을 `STARFISH` 2 : `SEA_URCHIN` 1로 섞고, 수심 50건 중 1건은 `NULL`, `image_key`는 MQTT 저장과 같은 형식으로 채웁니다.

#### 실행

사전 조건은 [연결 상태 API](#연결-상태-api-응답-속도-측정)와 같습니다(k6, `docker compose up -d`, 서버 실행).

```bash
# macOS, Linux
./k6/collections/run-collections.sh [시드 건수=10000] [엔드포인트별 요청 횟수=100] [라벨]
./k6/collections/run-collections.sh 100000 100 before-index
```

```powershell
# Windows (PowerShell)
.\k6\collections\run-collections.ps1 -Count 100000 -Iterations 100 -Label before-index
```

| 환경 변수 | 설명 |
|---|---|
| `BASE_URL`, `DB_USERNAME`, `DB_NAME`, `SKIP_SEED`, `KEEP_DATA` | 연결 상태 API 래퍼와 같습니다. |
| `SEED_DAYS` | 시드를 퍼뜨릴 최근 일수. 기본 30 |
| `PAGE_SIZE` | 목록 한 페이지 크기(`limit`). 기본 20 |
| `DEEP_PAGES` | `list_deep` 커서를 얻기 위해 넘길 페이지 수. 기본 100. 시드가 모자라면 마지막 페이지의 커서를 씁니다. |

- **시드 전과 측정 후에 로컬 DB의 `collections`를 비웁니다(`TRUNCATE`).** 기존 로컬 수거 기록도 사라지므로 로컬 DB에만 실행하세요.
- 측정 중에는 [수거 이벤트 발행기](#수거-이벤트-테스트)를 끄세요. 측정 중에 기록이 늘면 조건이 달라집니다.
- 리포트는 `k6/collections/results/collections-{시드 건수}rows-{날짜-시각}[-라벨].{html,json}`에 저장됩니다. 결과 JSON 형식이 같아서 비교는 연결 상태 API의 비교 스크립트에 경로를 넘겨 씁니다.

```bash
./k6/connections/compare-results.sh k6/collections/results/<이전>.json k6/collections/results/<이후>.json
```

### 로봇 상태 리플레이 API 응답 속도 측정

`/api/robots/replay`를 사용자 1명(VU 1)이 반복 호출해 응답 시간을 잽니다. 리플레이는 최근 1시간을 통째로 돌려주므로(0.5초 주기면 표본 7,200개, 응답 약 1MB) **한 번에 많은 표본을 읽고 JSON으로 만드는 데 얼마나 걸리는지**, 그리고 **보관 기간만큼 쌓인 오래된 상태가 조회를 느리게 하는지** 보는 것이 목적입니다.

| 측정 이름 | 요청 |
|---|---|
| `replay` | 최근 1시간 로봇 상태 |

- 리플레이가 "최근 1시간"을 조회하므로, 래퍼가 **실행할 때마다 `now()` 기준으로 최근 N시간(기본 24)에 0.5초 간격 시드를 새로 넣고** 바로 측정합니다. 시간당 7,200행이라 기본값이면 172,800행입니다.
- 시드의 각도는 roll(±10도)·pitch(±8도)·yaw(-180~180, 6분에 한 바퀴)를 함께 움직인 값이고, 각도를 50행 중 1행, 수심을 50행 중 1행(겹치지 않게) `NULL`로 두고, rc는 10초마다 8개 명령을 차례로 바꿉니다.
- 결과 JSON에는 응답 시간과 함께 표본 수(`sampleCount`)와 응답 크기(`responseBytes`)도 남깁니다.

#### 실행

사전 조건은 [연결 상태 API](#연결-상태-api-응답-속도-측정)와 같습니다(k6, `docker compose up -d`, 서버 실행).

```bash
# macOS, Linux
./k6/robots/run-robots.sh [시드 시간=24] [요청 횟수=100] [라벨]
./k6/robots/run-robots.sh 24 100 baseline
```

```powershell
# Windows (PowerShell)
.\k6\robots\run-robots.ps1 -Hours 24 -Iterations 100 -Label baseline
```

| 환경 변수 | 설명 |
|---|---|
| `BASE_URL`, `DB_USERNAME`, `DB_NAME`, `SKIP_SEED`, `KEEP_DATA` | 연결 상태 API 래퍼와 같습니다. |

- **시드 전과 측정 후에 로컬 DB의 `robot_states`를 비웁니다(`TRUNCATE`).** 로컬 DB에만 실행하세요.
- 측정 중에는 [로봇 상태 발행기](#로봇-상태-테스트)를 끄세요. 시드와 시각이 겹치는 상태는 저장되지 않고, 겹치지 않으면 표본 수가 달라집니다.
- 시드 시간을 보관 기간(`app.robot.state.retention`, 기본 1일)보다 길게 주면, 서버의 정리 작업(`cleanup-interval`, 기본 10분)이 측정 도중 오래된 행을 지울 수 있습니다. 기본값 24시간이면 거의 영향이 없습니다.
- 리포트는 `k6/robots/results/robots-{시드 시간}h-{날짜-시각}[-라벨].{html,json}`에 저장됩니다. 비교는 연결 상태 API의 비교 스크립트에 경로를 넘겨 씁니다.

```bash
./k6/connections/compare-results.sh k6/robots/results/<이전>.json k6/robots/results/<이후>.json
```

### 통과 기준

시나리오를 만들 때 스크립트의 `thresholds`로 통과 기준을 정합니다. 예를 들면 다음과 같습니다.

| 기준 | 통과 조건 (예) |
|---|---|
| `http_req_failed` | 실패한 요청이 1% 미만 |
| `http_req_duration` | 95%의 요청이 500ms 이내 (`p(95)<500`) |

- 결과에서 `✓`는 통과, `✗`는 실패입니다. 기준을 넘으면 종료 코드 `99`로 끝납니다.

### 규칙

- **로컬 서버에만 실행합니다.** develop·main 서버는 같은 호스트와 nginx, RDS를 공유하므로 부하를 걸면 다른 환경에도 영향이 갑니다.
- Jenkins MR CI에서는 실행하지 않습니다. 필요할 때 직접 실행합니다.
- 시나리오를 추가할 때는 `k6/{테스트 이름}/` 폴더를 만들어 그 안에 시나리오와 스크립트를 두고 `thresholds`를 함께 정합니다. 리포트는 그 폴더의 `results/`에 저장하며 `.gitignore`(`k6/*/results/`)가 git에서 제외합니다.
- 연결 상태 API 시나리오의 threshold(`summary`·`timeline` p95 1000ms)와 수거 기록 API 시나리오의 threshold(일곱 요청 모두 p95 1000ms), 로봇 상태 리플레이 API 시나리오의 threshold(`replay` p95 1000ms)는 임시 기준입니다. 데이터가 많을수록 넘을 수 있고, 넘으면 그 자체가 측정 결과입니다.
- k6로 부하를 걸면서 위 [SQL 로그](#sql-로그-p6spy)를 같이 보면 어떤 쿼리가 느려지는지 바로 확인할 수 있습니다.
- MQTT 수신 부하는 k6 기본 기능으로 칠 수 없습니다(별도 확장 `xk6-mqtt`가 필요합니다).
