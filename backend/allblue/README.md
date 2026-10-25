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

# 2. 인프라 컨테이너 실행 (PostgreSQL, Mosquitto)
docker compose up -d

# 3. 애플리케이션 실행 (local 프로필)
./gradlew bootRun
```

- 서버: http://localhost:8080
- Swagger UI: http://localhost:8080/swagger-ui.html (local, dev 프로필에서만 활성화)
- Health: http://localhost:8080/actuator/health
- Prometheus 메트릭: http://localhost:8080/actuator/prometheus

`application-local.yaml`의 모든 값에는 기본값이 있어서 `.env` 없이도 실행됩니다.
IntelliJ에서 실행할 때는 `.env`가 자동으로 로드되지 않으니, 필요하면 Run Configuration에 환경 변수를 등록하세요.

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
| `MQTT_BROKER_URL` | MQTT 브로커 주소 | `tcp://localhost:1883` | 필수 |
| `MQTT_CLIENT_ID` | MQTT 클라이언트 ID | `allblue-backend-local` | 선택 (기본 `allblue-backend`) |
| `MQTT_USERNAME` | MQTT 계정 (로컬 Mosquitto가 기동 시 생성) | `allblue` | 필수 |
| `MQTT_PASSWORD` | MQTT 비밀번호 | `allblue` | 필수 |
| `AWS_REGION` | AWS 리전 | `ap-northeast-2` | 선택 (기본 `ap-northeast-2`) |
| `S3_ENDPOINT` | S3 엔드포인트 (에뮬레이터용) | `http://localhost:4566` | 비워둠 (AWS S3 사용) |
| `S3_BUCKET` | 버킷 이름 | `allblue-local` | 필수 |
| `S3_ACCESS_KEY` | 액세스 키 | `test` | 필수 |
| `S3_SECRET_KEY` | 시크릿 키 | `test` | 필수 |
| `S3_PATH_STYLE` | path-style 접근 여부 | `true` | `false` |

> 로컬 S3 에뮬레이터는 아직 정해지지 않았습니다. 현재 로컬에서는 S3 기능을 사용할 수 없습니다.

## 파일 트리

```
backend/allblue
├── build.gradle                  # 의존성, 품질 도구(Checkstyle, SpotBugs, JaCoCo) 설정
├── settings.gradle
├── gradlew, gradlew.bat, gradle/ # Gradle Wrapper
├── Dockerfile                    # 멀티 스테이지 빌드 (JDK로 빌드, JRE로 실행)
├── .dockerignore
├── docker-compose.yaml           # 인프라 (로컬: PostgreSQL 18 + Mosquitto, develop 서버: Mosquitto만)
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

| Task | 설명 | 리포트 |
|---|---|---|
| `./gradlew bootRun` | 애플리케이션 실행 | - |
| `./gradlew bootJar` | 실행 가능한 JAR 생성 | `build/libs/` |
| `./gradlew test` | 테스트 실행. 끝나면 `jacocoTestReport`가 자동 실행됩니다. | `build/reports/tests/test/index.html` |
| `./gradlew checkstyleMain` | 네이버 컨벤션 검사. 경고가 하나라도 있으면 실패합니다 (`maxWarnings = 0`). | `build/reports/checkstyle/main.html` |
| `./gradlew spotbugsMain` | 정적 분석으로 버그 패턴 검사 (effort `MAX`, 신뢰도 `MEDIUM` 이상). 발견되면 실패합니다. | `build/reports/spotbugs/main.html` |
| `./gradlew jacocoTestReport` | 테스트 커버리지 리포트 생성 (HTML, XML) | `build/reports/jacoco/test/html/index.html` |
| `./gradlew jacocoTestCoverageVerification` | 라인 커버리지가 50% 미만이면 실패합니다. | - |
| `./gradlew check` | 위 검사 전체 실행: 테스트, Checkstyle, SpotBugs, 커버리지 검증 | 위 리포트 전체 |

- 테스트 코드에는 Checkstyle(`checkstyleTest`)과 SpotBugs(`spotbugsTest`)를 적용하지 않습니다.
- 커버리지 측정에서 `config`, `dto` 패키지와 `*Application` 클래스는 제외합니다.
- 커밋이나 MR 전에 `./gradlew check`가 통과하는지 확인하세요.
- 테스트는 로컬 PostgreSQL에 접속하므로, 실행 전에 `docker compose up -d`가 필요합니다.
