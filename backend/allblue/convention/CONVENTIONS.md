# 백엔드 코드 컨벤션

ALL Blue 백엔드에서 코드를 쓸 때 따르는 약속입니다. 빌드 도구가 강제하는 규칙(Checkstyle, SpotBugs, 커버리지)과 작업 방식은 [CLAUDE.md](../CLAUDE.md)에 있고, 이 문서는 그 위에서 "어떻게 쓸지"를 정합니다.
규칙을 바꾸면 이 문서를 같이 고칩니다.

## 0. 개발 환경 (IntelliJ IDEA 기준)

Checkstyle(네이버 규칙)은 경고 하나에도 빌드가 실패합니다. 아래는 **IntelliJ IDEA 기준** 설정이고, 다른 편집기를 쓰면 같은 효과를 내는 설정을 직접 찾아야 합니다.

### 줄바꿈과 들여쓰기

- Settings → Editor → Code Style → **Enable EditorConfig support**를 켭니다. 레포의 `.editorconfig`(LF 줄바꿈, 탭 들여쓰기)가 적용됩니다.
- Settings → Editor → Code Style → **Line separator**를 `Unix and macOS (\n)`로 둡니다.
- 이미 CRLF로 만든 파일은 프로젝트 창에서 파일이나 폴더를 고르고 File → File Properties → Line Separators → `LF`로 바꿉니다.

### 네이버 코드 스타일

- 네이버의 [hackday-conventions-java](https://github.com/naver/hackday-conventions-java) 저장소에서 IntelliJ용 포맷터 XML(`naver-intellij-formatter.xml`)을 받습니다.
- Settings → Editor → Code Style → Java → ⚙ → Import Scheme → IntelliJ IDEA code style XML로 가져옵니다.
- 같은 화면의 Imports 탭에서 "Class count to use import with '*'"와 "Names count to use static import with '*'"를 `99`처럼 크게 둡니다. Checkstyle이 별표 import를 금지합니다.
- import 순서와 들여쓰기는 이 포맷터로 맞춥니다. 손으로 맞추지 않습니다.

### 한 번에 정리하기

- 프로젝트 창에서 `src/main/java`(필요하면 `src/test/java`)를 오른쪽 클릭 → Reformat Code(`Ctrl + Alt + L`) → **Optimize imports**를 체크하고 실행합니다.
- Settings → Tools → **Actions on Save**에서 Reformat code와 Optimize imports를 켜 두면 저장할 때마다 맞춰집니다.
- 120자를 넘는 줄은 포맷터가 못 나누는 경우가 있어 직접 줄바꿈합니다.

### 편집기에서 위반 보기 (선택)

- **CheckStyle-IDEA** 플러그인을 설치합니다.
- Settings → Tools → Checkstyle에서 Checkstyle 버전을 `build.gradle`과 같은 `10.12.0`으로 고릅니다.
- Configuration File에 `config/checkstyle/naver-checkstyle-rules.xml`을 추가하고, 속성 `suppressionFile`에 `config/checkstyle/naver-checkstyle-suppressions.xml`의 경로를 넣습니다.
- 그러면 Gradle을 돌리지 않아도 편집기에 위반이 표시됩니다.

### Gradle 작업과 커버리지

- 실행·빌드 작업은 [README.md의 Gradle Task](../README.md#gradle-task), 검사 작업(`lint`, `test`, `fullCheck` 등), 언제 무엇을 돌리는지, 커버리지 규칙은 [README.md의 검사](../README.md#검사)를 참고합니다.

### 커밋 전 검사 훅 (선택)

[`convention/pre-commit`](pre-commit)은 커밋할 때 `./gradlew fullCheck --continue`를 실행하고, 실패하면 커밋을 막습니다. 강제가 아니라 원하는 사람만 켜는 훅입니다. MR CI도 같은 검사를 하므로, 켜 두면 CI에서 실패하는 일을 커밋 단계에서 미리 막을 수 있습니다.

- 스테이징된 파일 중 `backend/allblue/` 아래 파일이 있을 때만 실행합니다. 프론트엔드나 문서만 바꾼 커밋은 검사하지 않습니다.
- 검사 대상은 스테이징된 내용이 아니라 작업 폴더 전체입니다. 커밋하지 않을 변경이 남아 있으면 그 변경도 검사에 들어갑니다.
- 테스트까지 돌기 때문에 커밋마다 시간이 걸리고, Testcontainers 때문에 Docker가 실행 중이어야 합니다.
- Git 2.54 이상의 설정 기반 훅을 씁니다. 레포가 이미 쓰는 `core.hooksPath`(`.githooks`의 `prepare-commit-msg`)는 그대로 둔 채 함께 실행됩니다. `git --version`으로 버전을 확인합니다.

켜기 (레포 루트에서 한 번):

```bash
git config --local hook.allblue-fullcheck.event pre-commit
git config --local hook.allblue-fullcheck.command "sh backend/allblue/convention/pre-commit"
```

- 켜졌는지 확인: `git hook list pre-commit`에 `allblue-fullcheck`가 보이면 됩니다.
- 이번 커밋만 건너뛰기: `git commit --no-verify`
- 끄기: `git config --local --remove-section hook.allblue-fullcheck`

## 1. 패키지 구조

- 도메인(기능)으로 먼저 나누고, 그 안을 역할로 나눕니다.

| 패키지 | 내용 |
|---|---|
| `collection`, `robot`, `connection` | 테이블이 있는 도메인. 안에 `controller`, `service`, `repository`, `entity`, `dto`, `mqtt` |
| `stats` | 조회 전용 집계. 테이블 없이 `controller`, `service`, `dto` |
| `stream` | SSE 연결 관리와 이벤트 전송 |
| `image` | 로봇 이미지 업로드 |
| `infra` | 외부 시스템 연결. `infra/mqtt`(연결, 재연결, 토픽별 분배), `infra/storage`(S3) |
| `common` | 모든 도메인이 쓰는 것. `common/error`, `common/time` |
| `config` | Spring 설정(빈 등록)만. `config/properties`에 설정 클래스 |

- 폴더는 필요할 때 만듭니다. 빈 패키지를 미리 만들지 않습니다.
- 도메인끼리는 서비스로만 호출합니다. 다른 도메인의 리포지토리를 직접 쓰지 않습니다.
- MQTT 메시지를 무엇으로 처리할지는 각 도메인의 `mqtt` 패키지가 정하고, `infra/mqtt`는 연결과 분배만 합니다.
- 도메인 서비스는 SSE를 직접 다루지 않습니다. 저장 후 이벤트를 발행하고 `stream`이 받아서 보냅니다.
- `config`, `dto` 패키지는 커버리지에서 빠지므로 로직을 두지 않습니다.

## 2. JSON과 시각

- 요청·응답 JSON의 필드 이름은 snake_case입니다. 전역 Jackson 설정으로 처리하고, DTO마다 이름을 지정하지 않습니다.
- DTO는 Java `record`로 씁니다.
- 서버 안에서 시각은 `Instant`(UTC)로 다룹니다. DB는 `TIMESTAMPTZ`, JDBC 타임존은 UTC입니다.
- 응답에서만 KST 문자열로 바꿉니다. 형식은 `2026-10-19T09:35:00.000+09:00`(밀리초 3자리, `+09:00` 오프셋)으로 고정합니다. 표준 ISO 포맷터는 자릿수가 달라져서 쓰지 않습니다.
- 날짜만 있는 값(`days[].date`)은 `LocalDate`로, `2026-10-15` 형식입니다.
- "오늘", "이번 주", 날짜별·시간대별 집계는 KST 기준입니다. Java에서는 KST 날짜의 00:00을 `Instant`로 바꿔 조건에 쓰고, SQL에서는 `AT TIME ZONE 'Asia/Seoul'`로 바꾼 뒤 자릅니다.
- 시간대와 형식 상수는 `common/time`의 한 곳에서만 정의해 씁니다.
- JVM 기본 시간대는 바꾸지 않습니다. KST가 필요한 곳에서만 명시합니다.
- 현재 시각은 `Clock` 빈으로 얻습니다. 테스트에서 고정된 시각으로 바꾸기 위해서입니다.

## 3. 오류 응답

- 모든 오류는 RFC 9457 `ProblemDetail`로 응답하고, 오류 종류를 `code` 확장 필드로 붙입니다. `type`은 `about:blank`입니다.
- 오류 종류는 `ErrorCode` enum 한 곳에서 관리합니다.

| 필드 | 의미 |
|---|---|
| `status` | HTTP 상태. 오류 종류마다 고정 |
| `title` | 오류 종류의 짧은 이름. 표준 상태 문구(`Not Found` 등). 발생마다 바꾸지 않음 |
| `detail` | 사용자가 읽을 설명. 기본값을 두고, 발생 상황에 맞게 덮어쓸 수 있음 |
| `code` | 프론트가 분기에 쓰는 고정 식별자(`ErrorCode` 이름). 문구로 분기하지 않음 |

- `ErrorCode`는 처음부터 많이 만들지 않습니다. 공통 몇 개로 시작해서 기능을 만들 때 필요한 것만 추가합니다. 이름은 응답으로 나가므로 오타 없이, 한 번 정하면 바꾸지 않습니다.
- 의도한 오류는 `BusinessException(ErrorCode, detail)`으로 던집니다. 던지는 쪽은 로그를 남기지 않습니다.
- Spring 기본 예외(검증 실패, 잘못된 JSON, 없는 경로, 잘못된 메서드)도 같은 형식과 `code`로 응답합니다.
- 500 응답의 `detail`에는 예외 메시지, 스택 트레이스, SQL 같은 내부 정보를 넣지 않습니다. 원인은 로그에만 남깁니다.
- 전역 예외 처리기는 HTTP 요청 중의 예외만 받습니다. MQTT 콜백, `@Async`, `@Scheduled`, SSE 전송의 예외는 각 위치에서 잡아 처리하고 로그를 남깁니다.
- 응답 형식이나 `code`를 바꾸면 통신 명세의 "에러 응답" 절도 같이 고칩니다.

## 4. 로그

### 쓰는 방식

- 메시지는 영어 고정 문구로, 단어 첫 글자를 대문자로 씁니다(예: `"Business Exception"`, `"Mqtt Payload Rejected"`). 값은 문구에 섞지 않습니다. Loki 검색은 대소문자를 구분하므로 같은 로그는 항상 글자 그대로 같은 문구를 씁니다.
- 거를 값은 `log.atXxx().addKeyValue(...)`로 남깁니다. 키 이름은 snake_case이고, 명세와 같은 이름을 씁니다(`code`, `path`, `event_id`, `topic`, `state`).
- 예외는 `setCause(e)`나 마지막 인자로 넘겨 스택 트레이스를 남깁니다. `e.getMessage()`만 찍지 않습니다.
- 흐름 전체에 붙일 값(MQTT 처리 중의 `event_id`, `topic`)은 MDC에 넣고, 처리가 끝나면 반드시 지웁니다. 다른 스레드로 작업을 넘기면 MDC가 따라가지 않으니 값을 같이 넘깁니다.
- 반복 작업은 건마다 남기지 않고 끝난 뒤 요약 한 줄(처리 건수, 소요 시간)을 남깁니다.

### 수준

| 수준 | 기준 | 예 |
|---|---|---|
| ERROR | 사람이 확인하고 조치해야 하는 것 | 예상 못 한 예외, 5xx 비즈니스 예외, 재시도 후에도 실패한 S3 업로드 |
| WARN | 처리는 했지만 이상한 것. 반복되면 확인 | 형식이 틀린 MQTT 페이로드, 로봇 인증 실패, 큐가 꽉 차서 버린 메시지 |
| INFO | 드문 상태 변화 | 기동 완료, MQTT 연결·구독, 로봇 연결 상태 변경 |
| DEBUG | 개발 중 세부 정보 (운영에서는 꺼짐) | 중복 `event_id` 무시, SSE 연결·해제 |

- 4xx 비즈니스 예외는 로그를 남기지 않거나 DEBUG로 남깁니다. 5xx와 예상 못 한 예외는 ERROR와 함께 요청 경로(`path`)를 남깁니다.
- 인증 실패는 WARN으로 경로와 클라이언트 IP만 남깁니다.

### 남기지 않는 것

- API 키, 비밀번호, 토큰, 이미지 바이트, 페이로드나 요청 본문 전체
- 0.5초 주기 상태 메시지처럼 고빈도 흐름의 건별 로그
- 같은 예외를 여러 곳에서 남기는 것 (처리하는 한 곳에서만)
- 예외를 잡고 아무 흔적 없이 버리는 것 (최소 WARN)
- 모든 HTTP 요청 기록과 실행 시간 (nginx 접근 로그와 메트릭이 맡음)

### 형식

- 서버(`prod` 프로필)는 구조화 로그(JSON, `logstash` 형식)로 출력합니다. 로컬은 사람이 읽기 쉬운 텍스트입니다.
- Loki 라벨로 올리는 값은 종류가 몇 개뿐인 것(`level`, `container`, `env`)만입니다. `event_id`, 경로 같은 값은 필드로만 씁니다.

## 5. 설정과 환경 변수

- 설정 값은 `@ConfigurationProperties` + `@Validated` record로 묶어 읽습니다(`app.mqtt.*`, `app.s3.*`). 코드 곳곳에서 `@Value`를 쓰지 않습니다.
- `prod` 프로필의 필수 값에는 기본값을 두지 않습니다. 빠지면 기동 시 바로 실패하게 둡니다.
- 새 환경 변수는 `.env.example`, `application-local.yaml`(기본값 포함), `application-prod.yaml`(기본값 없음), README 표, Jenkins Credential(개발·운영 env 파일)에 함께 추가합니다.
- 비밀 값은 레포와 문서에 적지 않습니다.

## 6. 인증

- 대시보드는 로그인이 없습니다. Spring Security는 쓰지 않습니다.
- 로봇 이미지 업로드(`/api/robot/**`)는 `Authorization: Bearer <API 키>`를 `HandlerInterceptor`로 검사합니다. Filter는 예외가 전역 처리기로 가지 않아서 쓰지 않습니다.
- API 키 비교는 상수 시간 비교로 하고, 키 값은 로그에 남기지 않습니다.
- 로그인, 로봇별 키, 권한 구분이 필요해지면 그때 Spring Security를 검토합니다.

## 7. 동시성과 비동기

- 가상 스레드를 켭니다(`spring.threads.virtual.enabled`). 요청 처리, `@Async`, `@Scheduled`가 가상 스레드로 돕니다.
- 넘치면 안 되거나 순서가 중요한 작업(MQTT 처리, `robot/state` 묶음 저장)은 크기 제한이 있는 전용 실행기로 직접 관리합니다. 가상 스레드는 큐와 백프레셔가 없습니다.
- MQTT 콜백 스레드에서는 파싱만 하고 저장은 실행기로 넘깁니다. 콜백에서 예외를 밖으로 던지지 않습니다.
- DB 동시 작업은 커넥션 풀 크기로 제한된다고 보고 설계합니다.
- 저장 결과를 SSE로 보낼 때는 커밋 이후(`@TransactionalEventListener(AFTER_COMMIT)`)에 보냅니다.
- `ThreadLocal`에 큰 값을 두지 않습니다.
- 주기 작업은 `@Scheduled`와 SQL로 처리합니다. Spring Batch는 쓰지 않습니다.

## 8. 측정

- 실행 시간과 처리량은 로그가 아니라 Micrometer 메트릭으로 잽니다. HTTP, DB 커넥션, JVM은 자동으로 수집됩니다.
- HTTP가 아닌 흐름(MQTT 처리, 배치 저장, S3 업로드, SSE 전송, 통계 집계)은 Observation API로 잽니다. 나중에 분산 추적을 붙이면 같은 코드로 추적이 됩니다.
- 메트릭 이름은 `allblue.` 접두사로 시작합니다(예: `allblue.mqtt.message`).
- 태그에는 종류가 몇 개뿐인 값(토픽, 결과)만 넣습니다. `event_id`나 사용자 입력은 넣지 않습니다.
- p95 같은 분포는 필요한 대상에만 히스토그램을 켭니다.

## 9. 주석 (Javadoc)

- 클래스에는 왜 있고 무엇을 맡는지를 적습니다.
- 메서드에는 이름과 시그니처로 알 수 없는 약속만 적습니다: 멱등성, 부수 효과, 던지는 예외, `null` 허용, 시간대와 단위, 실행 스레드.
- 우선 적을 곳: 다른 도메인이 부르는 서비스의 public 메서드, MQTT 핸들러와 비동기 처리, 날짜 경계 계산.
- getter, 생성자, 이름이 곧 설명인 메서드에는 적지 않습니다. 설명 없는 `@param`, `@return`은 두지 않습니다.
- 명세를 옮겨 적지 말고 위치만 가리킵니다. 한국어로 씁니다.
- 코드를 바꾸면 주석도 확인합니다.

## 10. Lombok

- 자유롭게 씀: `@Getter`, `@RequiredArgsConstructor`, `@Slf4j`, 필드가 많을 때 `@Builder`
- JPA 엔티티: `@NoArgsConstructor(access = PROTECTED)`. `@Data`와 `@Setter`는 쓰지 않습니다. 값 변경은 의미 있는 메서드로 합니다.
- `@AllArgsConstructor`는 필드 순서가 바뀌면 인자가 뒤바뀔 수 있어 신중히 씁니다.
- DTO와 설정 클래스는 Lombok 대신 `record`를 씁니다.
- `lombok.config`로 생성 코드를 커버리지와 SpotBugs 검사에서 뺍니다.
- 상수만 모은 유틸 클래스는 `final` + private 생성자로 만듭니다.

## 11. API 문서 (Swagger)

- 컨트롤러에 `@Tag`, 메서드에 `@Operation(summary)`를 기본으로 답니다.
- DTO의 `@Schema`는 이름만으로 알 수 없는 필드에만 답니다: `null`이 정상인 값, 단위, 시각 형식, 해석하지 말아야 하는 값(`next_cursor`).
- 공통 오류 응답은 메서드마다 적지 않고 OpenAPI 전역 설정에서 붙입니다.
- 자세한 규칙은 통신 명세를 기준으로 하고, Swagger 설명은 짧게 씁니다.
