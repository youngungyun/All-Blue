# ALL Blue Backend

ALL Blue 모니터링 대시보드 백엔드 서버입니다.

- Java 25, Spring Boot 4.1, Gradle 9.8
- PostgreSQL 18 + Flyway, MQTT(Mosquitto, Paho v5), S3(Spring Cloud AWS)
- 관측: Spring Boot Actuator + Prometheus
- API 문서: springdoc-openapi(Swagger UI)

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
    │       ├── application-local.yaml  # 로컬 프로필 (기본값 포함)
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
