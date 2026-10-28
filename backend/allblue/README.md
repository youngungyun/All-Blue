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

로컬 MediaMTX(`allblue-mediamtx`)는 인증 없이 송출과 재생이 가능합니다. 로봇 대신 테스트 영상을 `robot-cam` 경로로 보냅니다(`ffmpeg` 필요).

```bash
ffmpeg -re -f lavfi -i testsrc=size=1280x720:rate=30 -c:v libx264 -profile:v baseline -bf 0 -g 30 -b:v 2M -pix_fmt yuv420p -f rtsp -rtsp_transport tcp rtsp://127.0.0.1:8554/robot-cam
```

- 송출 주소는 `localhost`가 아니라 **`127.0.0.1`**로 씁니다. Windows에서 `localhost`가 IPv6(`::1`)로 먼저 해석되는데 컨테이너 포트는 IPv4(`127.0.0.1`)에만 열려 있어서, `ffmpeg`가 연결하지 못하고 멈춥니다.

- 재생 확인: 브라우저에서 `http://localhost:8889/robot-cam/`
- 프론트엔드의 `VITE_MEDIA_BASE_URL` 기본값(`http://localhost:8889`)이 이 서버를 가리킵니다.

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
├── k6/
│   └── smoke.js                  # k6 부하 테스트 스크립트 (/api/ping)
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

[k6](https://grafana.com/docs/k6/latest/)로 API에 부하를 걸어 응답 시간과 오류율을 확인합니다. 스크립트는 `k6/`에 있습니다.
k6는 프로젝트 의존성이 아니라 **컴퓨터에 따로 설치하는 도구**입니다. `./gradlew`로 설치되지 않습니다.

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

# 터미널 2: 부하 테스트
k6 run k6/smoke.js
```

| 옵션 | 설명 |
|---|---|
| `-e BASE_URL=http://localhost:8080` | 대상 서버 주소. 기본값은 `http://localhost:8080` |
| `--stage 3s:5,3s:5,1s:0` | 스크립트의 부하 단계 대신 짧은 단계로 실행. 스크립트가 도는지만 빠르게 확인할 때 씁니다. |

```bash
k6 run --stage 3s:5,3s:5,1s:0 k6/smoke.js
```

#### Docker로 실행

k6를 설치하지 않고 `grafana/k6` 이미지로 실행합니다. 컨테이너 안에서 내 컴퓨터의 서버로 접속하므로 `localhost` 대신 `host.docker.internal`을 씁니다.

```bash
# macOS, Linux (Docker Desktop)
docker run --rm -i -e BASE_URL=http://host.docker.internal:8080 grafana/k6 run - < k6/smoke.js
```

```powershell
# Windows (PowerShell)
Get-Content k6/smoke.js | docker run --rm -i -e BASE_URL=http://host.docker.internal:8080 grafana/k6 run -
```

- Linux의 Docker Engine(Docker Desktop이 아닌 경우)은 `host.docker.internal`이 없어서 `--add-host=host.docker.internal:host-gateway`를 `docker run`에 추가합니다.

### 시나리오와 통과 기준

`k6/smoke.js`는 `GET /api/ping`을 보냅니다. 가상 사용자(VU)를 30초 동안 20명까지 늘리고, 1분 유지한 뒤 10초 동안 줄입니다.

| 기준 | 통과 조건 |
|---|---|
| `http_req_failed` | 실패한 요청이 1% 미만 |
| `http_req_duration` | 95%의 요청이 500ms 이내 (`p(95)<500`) |

- 결과에서 `✓`는 통과, `✗`는 실패입니다. 기준을 넘으면 종료 코드 `99`로 끝납니다.
- 기준 값은 `k6/smoke.js`의 `thresholds`에서 바꿉니다.

### 규칙

- **로컬 서버에만 실행합니다.** develop·main 서버는 같은 호스트와 nginx, RDS를 공유하므로 부하를 걸면 다른 환경에도 영향이 갑니다.
- Jenkins MR CI에서는 실행하지 않습니다. 필요할 때 직접 실행합니다.
- 시나리오를 추가할 때는 `k6/<이름>.js`로 만들고 `thresholds`를 함께 정합니다.
- k6로 부하를 걸면서 위 [SQL 로그](#sql-로그-p6spy)를 같이 보면 어떤 쿼리가 느려지는지 바로 확인할 수 있습니다.
- MQTT 수신 부하는 k6 기본 기능으로 칠 수 없습니다(별도 확장 `xk6-mqtt`가 필요합니다).
