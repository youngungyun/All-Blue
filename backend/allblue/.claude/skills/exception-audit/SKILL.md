---
name: exception-audit
description: ALL Blue 백엔드 코드를 분석해 처리되지 않은 예외를 찾아 정리한다. 사용자가 "처리 안 된 예외 찾아줘", "예외 처리 점검해줘", "500 나는 곳 정리해줘", "MQTT 수신이 죽을 수 있는 곳 봐줘"처럼 예외 처리 점검을 요청하면 사용한다. 진입점(REST, SSE, MQTT 콜백, 스케줄러, 비동기, 기동) 목록을 만든 뒤 예외 전파 추적(trace-exception-flows)과 catch·throw 코드 검사(audit-exception-handling) 서브 에이전트 2개를 병렬로 돌리고, .claude/workspace에 저장된 결과 파일을 검증·취합해 미처리 예외 목록과 고칠 순서(summary.md)를 보고한다. 코드는 고치지 않는다.
argument-hint: "[패키지·파일 경로 | diff] (생략하면 src/main/java 전체, diff면 develop 대비 변경 파일과 그 호출 경로)"
allowed-tools: Agent, Read, Write, Grep, Glob, Bash(./gradlew compileJava *), Bash(./gradlew compileJava), Bash(git diff *), Bash(git status *), Bash(git rev-parse *), Bash(git branch *), Bash(git merge-base *), Bash(date *)
---

# 미처리 예외 점검 (메인 에이전트)

이 백엔드에서 처리되지 않은 예외는 곳마다 다르게 터집니다. REST에서는 명세(RFC 9457 `ProblemDetails`)와 다른 500 응답, MQTT 콜백에서는 Paho 클라이언트 연결 끊김과 수신 중단, 스케줄러에서는 `robot_states` 정리 누락, 비동기 작업에서는 아무 흔적 없는 실패가 됩니다. 메인 에이전트는 진입점 목록을 만들어 공유하고, 서브 에이전트 2개에 나눠 분석한 뒤 결과 파일을 읽어 검증하고 하나로 합칩니다.
서브 에이전트는 다른 서브 에이전트를 부를 수 없으므로, 이 오케스트레이션은 반드시 메인 대화에서 실행합니다. 결과 전달은 `.claude/workspace/README.md` 규칙을 따릅니다.

실행 폴더: `.claude/workspace/exception-{date +%Y%m%d-%H%M%S}/`

## 1. 준비

1. `git rev-parse --short HEAD`, `git branch --show-current`, `git status --porcelain`으로 기준 커밋, 브랜치, dirty 여부를 구합니다.
2. 분석 범위를 정합니다. 예외는 호출 경로를 따라 퍼지므로, 일부만 분석할 때도 그 코드에 닿는 진입점과 전역 예외 처리기는 항상 범위에 넣습니다.
   - 인자 없음: `src/main/java` 전체
   - 패키지·파일 경로: 그 경로 + 그 코드를 부르는 진입점
   - `diff`: `git merge-base HEAD origin/develop`(없으면 `develop`) 대비 변경된 `src/main/java` 파일 + 그 코드를 부르는 진입점
3. `./gradlew compileJava`로 컴파일되는지 확인합니다. 실패하면 서브 에이전트를 부르지 않고, 컴파일 오류를 `summary.md`(`status: 실패`)에 적어 보고한 뒤 멈춥니다.
4. **진입점 목록**을 Grep으로 만듭니다. 서브 에이전트가 같은 목록을 기준으로 보게 하기 위해서입니다.
   - REST·SSE: `@RestController`, `@Controller`, `SseEmitter`, `ResponseBodyEmitter`
   - 전역 예외 처리: `@RestControllerAdvice`, `@ControllerAdvice`, `@ExceptionHandler`, `ResponseEntityExceptionHandler`, `ProblemDetail`, `ErrorResponse`, 설정의 `spring.mvc.problemdetails`
   - MQTT: `MqttCallback`, `messageArrived`, `disconnected`, `mqttErrorOccurred`, `connectComplete`, `IMqttMessageListener`, `subscribe(`
   - 스케줄·비동기·이벤트: `@Scheduled`, `@Async`, `@EventListener`, `@TransactionalEventListener`, `CompletableFuture`, `ExecutorService`, `TaskExecutor`, `AsyncUncaughtExceptionHandler`
   - 기동: `ApplicationRunner`, `CommandLineRunner`, `@PostConstruct`, `SmartLifecycle`, `ApplicationReadyEvent`
   - 외부 호출: `S3Client`, `S3Template`, `ObjectMapper`/`JsonMapper`(Jackson 3, `tools.jackson`), `JdbcTemplate`, 리포지토리 네이티브 쿼리
5. 최근 `/full-test` 결과가 있으면 재사용합니다. `.claude/workspace/test-*/run-spotbugs.md` 중 가장 최근 것의 `commit`이 현재 `HEAD`와 같고 `dirty: false`면, 예외 관련 패턴(`DE_MIGHT_IGNORE`, `REC_CATCH_EXCEPTION`, `RV_RETURN_VALUE_IGNORED*`, `NP_*`, `OBL_*`, `OS_OPEN_STREAM*`) 항목을 `scope.md`에 옮겨 적습니다. 조건이 안 맞으면 "없음"으로 적고 SpotBugs를 따로 돌리지 않습니다.

## 2. scope.md 쓰기

`<실행 폴더>/scope.md`에 공통 frontmatter(`agent: exception-audit`)와 다음을 씁니다.

```markdown
# 예외 점검 범위
- 브랜치·커밋: <브랜치> @ <commit> (커밋하지 않은 변경: 있음|없음)
- 범위: src/main/java 전체 | <경로> | diff(<base>..HEAD)
- 컴파일: 성공
- 참고 SpotBugs: <test-* 폴더 경로와 예외 관련 항목, 없으면 "없음">
- 주의: 코드 수정 금지. 빌드·테스트 실행 금지(분석만).

## 진입점
| 종류 | 위치(파일:줄) | 이름 | 비고 |
|---|---|---|---|
| REST | … | GET /api/... | |
| MQTT 콜백 | … | messageArrived | 토픽 … |
| 스케줄 | … | 정리 작업 | fixedRate … |

## 전역 예외 처리
- 위치와 처리하는 예외 타입 목록 (없으면 "없음")
- spring.mvc.problemdetails.enabled: true | false | 설정 없음

## 분석 대상 파일
- 경로
```

## 3. 서브 에이전트 2개를 병렬로 호출

**한 메시지에서** Agent 도구를 두 번 호출해 동시에 실행합니다. 프롬프트는 짧게, 다음만 넣습니다.

> 실행 폴더: `.claude/workspace/exception-{시각}/`. `scope.md`를 읽고 분석한 뒤 결과를 `<결과 파일>`에 저장하세요. 코드는 수정하지 마세요.

| subagent_type | 관점 | 결과 파일 |
|---|---|---|
| `trace-exception-flows` | 진입점마다 던져질 수 있는 예외를 추적해, 경계 밖으로 새는 예외와 그 결과(500, 연결 끊김, 작업 중단, 흔적 없음)를 정리 | `trace-exception-flows.md` |
| `audit-exception-handling` | catch·throw 코드 자체의 문제(삼킴, 원인 유실, 넓은 catch, 트랜잭션 롤백 규칙, 인터럽트, 자원 누수, 잘못된 상태 코드) | `audit-exception-handling.md` |

## 4. 결과 파일 읽고 취합

서브 에이전트의 응답이 아니라 **실행 폴더의 결과 파일 2개를 읽어서** 정리합니다.

1. **누락 확인**: 결과 파일이 없거나 `status`가 `완료`가 아니면 그 관점은 분석되지 않았다고 기록합니다. 통과로 간주하지 않습니다.
2. **검증**: `높음`·`중간` 항목은 해당 코드 위치를 직접 읽고, 예외가 실제로 그 경로로 던져지는지(호출하는 메서드의 시그니처, 라이브러리가 던지는 예외 타입) 확인합니다. 이미 상위에서 처리되거나 일어날 수 없는 경로면 버리고, 애매하면 `확인 필요`로 둡니다.
3. **중복 합치기**: 같은 예외가 두 관점에서 나오면(예: 추적에서 "MQTT 콜백 밖으로 `DataIntegrityViolationException`이 샘", 코드 검사에서 "중복 `event_id`를 예외로 처리함") 하나로 합치고 두 근거를 함께 적습니다.
4. **심각도 재조정**: 이 시스템에 실제로 미치는 영향 기준으로 맞춥니다.
   - 높음: MQTT 수신이 멈추거나 연결이 끊김, 데이터 손실(수거 기록·이미지가 저장되지 않고 흔적 없음), 스케줄 작업이 조용히 멈춤, 기동 실패가 의도와 다름, 예외 메시지·스택이 API 응답으로 노출
   - 중간: 클라이언트 잘못(잘못된 파라미터·본문)이 500으로 응답, 명세와 다른 오류 형식(`ProblemDetails` 아님), 원인 없는 로그, 중복 수신(QoS 1)을 ERROR로 기록
   - 낮음: 예외 계층·메시지 정리처럼 개선하면 좋은 점

## 5. summary.md 저장과 보고

`<실행 폴더>/summary.md`에 공통 frontmatter(`agent: exception-audit`, 그리고 `result: 문제 없음|문제 있음|일부 미검사`, `high: N`, `medium: N`, `low: N`)와 아래 본문을 저장합니다.

```
## 미처리 예외 점검 결과: 문제 없음 | 문제 있음 | 일부 미검사

- 범위: <범위>, 진입점 N개 (REST N, SSE N, MQTT N, 스케줄 N, 비동기 N, 기동 N)
- 검사한 코드: <브랜치> @ <commit>, 커밋하지 않은 변경 있음/없음

### 처리되지 않은 예외
| # | 예외 | 발생 위치 | 진입점 | 지금 결과 | 처리해야 할 방법 | 심각도 |
|---|---|---|---|---|---|---|
| 1 | DataIntegrityViolationException | CollectionService.java:42 | MQTT 콜백 robot/collection | 콜백 밖으로 전파 → Paho 연결 끊김 | ON CONFLICT DO NOTHING으로 멱등 저장 | 높음 |

### 예외 처리 코드의 문제
1. **요약** — [파일:줄](경로:줄) (관점: 전파 추적/코드 검사)
   문제 … / 제안 …

### 고칠 순서
1. 위 표·목록의 번호로, 영향이 큰 것과 여러 항목을 한 번에 해결하는 것(예: 전역 예외 처리기 추가)부터

### 잘된 점
- 1~3개 (실제로 있을 때만)

### 분석 범위 밖
- 확인하지 못한 것, 실패한 관점, `확인 필요` 항목, 실행해 봐야 알 수 있는 것(라이브러리 내부 동작)
```

- 사용자에게는 같은 내용을 보여 주고, 위치는 `[파일명:줄](경로:줄)` 형식으로 씁니다. 끝에 실행 폴더 경로를 적습니다.
- 진입점이 하나도 없으면(초기 프로젝트) 그 사실과 확인한 범위만 보고하고, 새 진입점을 만들 때 따를 처리 방식(위 심각도 기준의 높음 항목)을 한 줄로 남깁니다.
- 코드는 고치지 않습니다. 끝에 "높음 항목부터 고칠까요?"처럼 다음 행동을 한 가지만 제안합니다. 고치기로 하면 `/implement`로 진행하고, 각 항목에 실패 경로 테스트를 함께 추가합니다.
