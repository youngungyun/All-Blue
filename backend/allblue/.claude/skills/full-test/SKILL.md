---
name: full-test
description: ALL Blue 백엔드 전체 검증. 사용자가 "전체 테스트", "통합 테스트 돌려줘", "MR 전에 다 검사해줘", "check 돌려줘"처럼 전체 검사를 요청하면 사용한다. 테스트+커버리지, SpotBugs, Checkstyle 실행 서브 에이전트 3개를 병렬로 돌리고, .claude/workspace에 저장된 결과 파일을 취합해 문제 위치와 고칠 순서(summary.md)를 보고한다. 코드는 고치지 않는다.
argument-hint: "(인자 없음)"
allowed-tools: Agent, Read, Write, Grep, Glob, Bash(./gradlew *), Bash(./gradlew.bat *), Bash(docker info *), Bash(git status *), Bash(git rev-parse *), Bash(git branch *), Bash(date *)
---

# 전체 테스트 (메인 에이전트)

`./gradlew check`가 하는 검사(테스트, 커버리지, SpotBugs, Checkstyle)를 서브 에이전트 3개에 나눠 동시에 실행하고, 그들이 저장한 결과 파일을 읽어 하나의 보고서로 합칩니다.
서브 에이전트는 다른 서브 에이전트를 부를 수 없으므로, 이 오케스트레이션은 반드시 메인 대화에서 실행합니다.
결과 전달은 `.claude/workspace/README.md`의 규칙을 따릅니다.

## 1. 사전 준비 (메인 에이전트가 직접)

1. 작업 디렉터리가 `backend/allblue`인지 확인합니다.
2. `date +%Y%m%d-%H%M%S`로 실행 폴더 `.claude/workspace/test-{시각}/`을 정합니다.
3. `git rev-parse --short HEAD`, `git branch --show-current`, `git status --porcelain`으로 기준 커밋, 브랜치, dirty 여부를 구합니다.
4. 컴파일을 먼저 한 번 돌립니다:
   ```bash
   ./gradlew compileJava compileTestJava
   ```
   - 세 서브 에이전트가 같은 컴파일 결과를 공유하므로, 미리 컴파일해 두면 동시에 실행할 때 Gradle 락 경합과 중복 컴파일이 줄어듭니다.
5. `<실행 폴더>/scope.md`에 공통 frontmatter(`agent: full-test`)와 다음을 씁니다.
   ```markdown
   # 검사 범위
   - 브랜치: <브랜치>
   - 기준 커밋: <commit> (커밋하지 않은 변경: 있음|없음)
   - 사전 컴파일: 성공 | 실패
   - 주의: 컴파일은 끝났음. clean, --rerun-tasks 금지. 다른 서브 에이전트가 같은 빌드 디렉터리를 동시에 사용함.
   ```
6. **컴파일이 실패하면 서브 에이전트를 부르지 않습니다.** 컴파일 오류(`파일:줄`과 메시지)를 `summary.md`(`status: 실패`)에 정리해 저장하고 보고한 뒤 멈춥니다.

## 2. 서브 에이전트 3개를 병렬로 호출

**한 메시지에서** Agent 도구를 세 번 호출해 동시에 실행합니다. 프롬프트는 짧게, 다음만 넣습니다.

> 실행 폴더: `.claude/workspace/test-{시각}/`. `scope.md`를 읽고 검사를 실행한 뒤 결과를 `<결과 파일>`에 저장하세요. 코드·설정은 수정하지 마세요.

| subagent_type | 하는 일 | 결과 파일 |
|---|---|---|
| `run-tests` | Docker 확인 → `./gradlew test jacocoTestCoverageVerification --continue` → 실패 원인 분류, 라인 커버리지 | `run-tests.md` |
| `run-spotbugs` | `./gradlew spotbugsMain --continue` → 버그 패턴별 정리, 오탐 여부 | `run-spotbugs.md` |
| `run-checkstyle` | `./gradlew checkstyleMain --continue` → 규칙별 위반 정리 | `run-checkstyle.md` |

## 3. 결과 파일 읽고 취합

서브 에이전트의 응답이 아니라 **실행 폴더의 결과 파일 3개를 읽어서** 정리합니다.

1. 결과 파일이 없거나 `status`가 `실행 불가`면 그 검사는 하지 못한 것으로 기록합니다. 통과로 간주하지 않습니다.
2. 전체 상태: 하나라도 실패면 `실패`, 실패는 없고 하지 못한 검사가 있으면 `일부 미검사`, 모두 통과면 `통과`.
3. **같은 원인 묶기**: 같은 파일·줄에서 여러 검사가 걸린 경우(예: SpotBugs NPE와 그 경로의 테스트 실패) 하나의 문제로 묶습니다.
4. **고칠 순서 정하기**:
   1. 컴파일·환경 문제 (다른 검사를 막음)
   2. 테스트 실패 중 `코드 버그`, `스키마`
   3. SpotBugs `실제 문제`
   4. 커버리지 미달
   5. Checkstyle 위반 (`자동 수정 가능` 먼저)
   6. SpotBugs `오탐 가능성` (예외 등록 여부는 사용자에게 확인)
5. 실패 원인이 애매하면 메인 에이전트가 해당 코드나 리포트를 직접 읽고 확인한 뒤 적습니다.

## 4. summary.md 저장과 보고

`<실행 폴더>/summary.md`에 공통 frontmatter(`agent: full-test`, 그리고 `result: 통과|실패|일부 미검사`)와 아래 본문을 저장합니다. 다른 스킬(`/implement`, `/mr`)은 이 파일을 읽습니다.

```
## 전체 테스트 결과: 통과 | 실패 | 일부 미검사

| 검사 | 상태 | 요약 |
|---|---|---|
| 테스트 | 통과/실패/실행 불가 | 총 N, 실패 N |
| 커버리지 | 통과/미달 | 라인 NN.N% (기준 50%) |
| SpotBugs | 통과/실패/실행 불가 | N건 (실제 N, 오탐 가능성 N) |
| Checkstyle | 통과/실패/실행 불가 | N건, 규칙 N개 |

- 검사한 코드: <브랜치> @ <commit>, 커밋하지 않은 변경 있음/없음

### 고칠 순서
1. **요약** — [파일:줄](경로:줄) (검사: 테스트/SpotBugs/Checkstyle)
   원인 … / 해결 방향 …

### 검사하지 못한 것
- 이유와 함께 (예: Docker가 꺼져 있어 테스트 미실행)

### 리포트
- build/reports/tests/test/index.html
- build/reports/jacoco/test/html/index.html
- build/reports/spotbugs/main.html
- build/reports/checkstyle/main.html
- 상세: <실행 폴더>/run-*.md
```

- 사용자에게는 같은 내용을 보여 줍니다. 모두 통과하면 표와 한 줄 결론, 실행 폴더 경로만 보고합니다.
- 코드는 고치지 않습니다. 끝에 "1번부터 고칠까요?"처럼 다음 행동을 한 가지만 제안합니다.
