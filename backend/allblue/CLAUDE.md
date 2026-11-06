# ALL Blue Backend

수중 로봇(불가사리·성게 수거)의 MQTT 데이터를 받아 저장하고 모니터링 대시보드에 제공하는 백엔드입니다.
실행 방법, 환경 변수, Gradle Task 상세는 [README.md](README.md)를 참고합니다.
DB 스키마와 통신 명세 같은 참고 문서 위치는 AGENTS.md에 있습니다.

@AGENTS.md

## 스택 (최신 버전 주의)

- Java 25, Spring Boot 4.1, Gradle 9.8 (Wrapper 사용)
- PostgreSQL 18 + Flyway, MQTT(Mosquitto, Paho **v5** 클라이언트), S3(Spring Cloud AWS 4.1)
- Actuator + Prometheus, springdoc-openapi 3.x
- Spring Boot 4 기준으로 작성합니다. Boot 3 이하의 예전 API, 예전 스타터 이름(예: `spring-boot-starter-web`)을 쓰지 않습니다. 확실하지 않으면 `build.gradle`의 의존성을 먼저 확인합니다.

## 명령어

```bash
docker compose up -d                 # 로컬 실행용 인프라(PostgreSQL, Mosquitto, MediaMTX). 테스트에는 필요 없음(Testcontainers가 띄움)
./gradlew compileJava                # 빠른 컴파일 확인
./gradlew lint                       # Checkstyle만 (네이버 컨벤션, 경고 0개여야 통과)
./gradlew test                       # 테스트 + JaCoCo 리포트
./gradlew fullCheck                  # 테스트, Checkstyle, SpotBugs, 커버리지(분기 50%) 전체 (check와 같음)
```

- 작업을 끝냈다고 보고하기 전에 `./gradlew fullCheck`(필요하면 `--continue`)를 돌리고 결과를 그대로 보고합니다. 실패를 숨기거나 규칙을 끄는 방식으로 통과시키지 않습니다.
- Windows에서는 `gradlew.bat`도 쓸 수 있습니다.
- 로컬 수동 테스트용 스크립트는 `scripts/{목적}/`에 둡니다(예: `scripts/heartbeat/`의 heartbeat 발행기, 사용법은 [README.md](README.md)의 "로봇 heartbeat 테스트"). macOS/Linux(`.sh`)와 Windows(`.ps1`) 쌍으로 만듭니다.
- 로컬 SQL 로그는 p6spy(`developmentOnly`)가 찍습니다. `show-sql`을 다시 켜지 않습니다. 배포 이미지에는 들어가지 않습니다.
- k6는 로컬 서버에만 실행합니다. develop·main 서버에는 부하를 걸지 않고, MR CI에도 넣지 않습니다. 설치·실행은 [README.md](README.md)의 "부하 테스트 (k6)"를 참고합니다.

## 코드 규칙

- 네이버 Checkstyle 규칙을 따릅니다. **들여쓰기는 탭**입니다(`.editorconfig`). `maxWarnings = 0`이라 경고 하나도 빌드 실패입니다.
- SpotBugs는 effort `MAX`, 신뢰도 `MEDIUM` 이상이 실패입니다. 예외가 필요하면 `config/spotbugs/spotbugs-exclude.xml`에 이유를 주석으로 남기고 추가합니다.
- 규칙 파일(`config/checkstyle/*`, `config/spotbugs/*`)이나 `build.gradle`의 품질 기준을 완화하려면 먼저 사용자에게 확인합니다.
- 커버리지에서 `config`, `dto` 패키지와 `*Application`은 제외됩니다. 로직을 이 패키지에 두지 않습니다.
- 패키지 루트는 `com.ssafy.allblue`입니다.

### 컨벤션

- 패키지 구조, JSON과 시각, 오류 응답, 로그, 설정, 인증, 동시성, 측정, 주석, Lombok, Swagger의 약속은 [convention/CONVENTIONS.md](convention/CONVENTIONS.md)를 따릅니다. 코드를 쓰기 전에 해당 절을 확인합니다.
- 자주 틀리는 것만 요약하면:
  - 시각은 서버 안에서 `Instant`(UTC), 응답에서만 KST 고정 형식. 날짜 경계("오늘", "이번 주")는 KST로 계산합니다.
  - 오류는 `BusinessException(ErrorCode, detail)`으로 던지고, 던지는 쪽은 로그를 남기지 않습니다.
  - 로그 메시지는 영어 고정 문구(예: `"Business Exception"`), 값은 `addKeyValue`로. API 키·비밀번호·페이로드 전체는 남기지 않습니다.

## DB 스키마 (Flyway)

- 스키마는 Flyway 마이그레이션(`src/main/resources/db/migration`)으로만 바꿉니다. JPA는 `ddl-auto: validate`라서 엔티티와 스키마가 다르면 기동에 실패합니다.
- `develop`/`main`에 올라간 마이그레이션 파일은 **수정하지 않습니다.** 변경은 `V{다음 번호}__설명.sql` 새 파일로 추가합니다. (`.claude/hooks/protect-flyway-migrations.mjs` 훅이 막습니다.)
- 엔티티를 바꾸면 같은 작업에서 마이그레이션도 함께 추가합니다.
- 시각 컬럼은 `TIMESTAMPTZ`, JDBC 타임존은 UTC입니다.

## 도메인 메모

- `collections.event_id`(UUID)는 로봇이 만들며 MQTT QoS 1 중복 수신을 막는 키입니다. 저장은 멱등이어야 합니다.
- 수거 이미지와 메타데이터는 비동기로, 순서 없이 도착합니다. 어느 쪽이 먼저 와도 `image_key`가 채워져야 합니다.
- `robot_states`는 0.5초 주기로 들어오며 `app.robot.state.retention`(기본 1일)만큼 보관합니다(`ON CONFLICT DO NOTHING`, `app.robot.state.cleanup-interval`(기본 10분)마다 정리). 리플레이 API는 최근 1시간만 조회합니다.

## 설정과 시크릿

- `.env`는 읽거나 수정하지 않습니다. 새 환경 변수는 `.env.example`, `application-local.yaml`(기본값 포함), `application-prod.yaml`(기본값 없음), README 표에 함께 추가합니다.
- `prod` 프로필에는 필수 값에 기본값을 넣지 않습니다. 빠지면 기동 시 바로 실패하게 둡니다.

## Claude Code 하네스

| 스킬 | 언제 | 하는 일 |
|---|---|---|
| `/implement [요구사항\|이슈 키]` | 기능 구현 요청 | 계획(승인) → 구현 → `/full-test` 검증·수정(최대 3회) → `/review-code` 반영 → 보고 |
| `/full-test` | 전체 테스트 요청 | 컴파일 후 `run-tests`, `run-spotbugs`, `run-checkstyle` 서브 에이전트 병렬 실행 → 고칠 순서 정리 |
| `/review-code [대상]` | 코드 리뷰 요청 | `review-design`, `review-performance`, `review-completeness` 서브 에이전트 병렬 리뷰 → 검증·취합 |
| `/mr` | MR 작성 요청 | 최신 검사·리뷰 결과로 GitLab MR 템플릿 초안 작성 (push는 사용자가) |
| `/exception-audit [대상\|diff]` | 예외 처리 점검 요청 | 진입점 목록 작성 후 `trace-exception-flows`(전파 추적), `audit-exception-handling`(catch·throw 검사) 서브 에이전트 병렬 분석 → 미처리 예외 목록·고칠 순서 정리 |
| `/perf-measure <inspect\|measure\|compare> [인자]` | 실행 성능 측정 요청 | 확인·백업 후 `analyze-query-plans`(쿼리·실행 계획) 또는 `run-k6-measure`(k6) 실행, 또는 결과 비교 → 수치·해석 정리 |
| `/harness [설명]` | 하네스 작성 요청 | 설계(승인) → 스킬·에이전트·규칙·훅 작성 → `review-harness` 검증·수정(최대 2회) → 보고 |

- 정의 위치: 에이전트 `.claude/agents/*.md`, 스킬 `.claude/skills/*/SKILL.md`, 경로별 규칙 `.claude/rules/*.md`(해당 경로 파일을 다룰 때만 로드).
- 서브 에이전트는 다른 서브 에이전트를 부를 수 없어서, 취합하는 메인 역할은 스킬로 둡니다.
- **결과 전달**: 에이전트·스킬 사이의 결과물은 `.claude/workspace/{종류}-{시각}/`에 마크다운으로 저장하고, 받는 쪽은 그 파일을 읽습니다. 규칙은 [.claude/workspace/README.md](.claude/workspace/README.md).
- 가드레일: Flyway 마이그레이션 보호(파일 도구), 셸 명령 가드(`.env` 읽기, 마이그레이션 셸 수정, `git push`, `docker compose down -v` 차단), `build.gradle`·`config/**` 수정 시 확인.

## Git

- 브랜치: `<type>/S15P31C102-<번호>/<name>` (type: feature, bugfix, refactor, docs, chore). `develop`에서 분기하고 `develop`으로 MR합니다.
- 커밋 메시지에는 type과 Jira 키를 쓰지 않습니다. `.githooks/prepare-commit-msg`가 `[type] S15P31C102-xx`를 앞에 붙입니다. (최초 1회 `git config --local core.hooksPath .githooks`)
- MR 제목은 `[type] S15P31C102-xx 설명`, 본문은 `.gitlab/merge_request_templates/Default.md`를 따릅니다.
- `main`, `develop`에 직접 push하지 않습니다. push는 사용자가 직접 합니다.
