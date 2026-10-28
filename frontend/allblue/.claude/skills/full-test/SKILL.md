---
name: full-test
description: ALL Blue 프론트엔드 전체 검증. 사용자가 "전체 테스트", "검사 다 돌려줘", "MR 전에 다 검사해줘", "빌드·린트·테스트 확인해줘"처럼 전체 검사를 요청하면 사용한다. 테스트+커버리지, 린트+포맷, 타입 검사+빌드, Playwright E2E 실행 서브 에이전트 4개를 병렬로 돌리고, .claude/workspace에 저장된 결과 파일을 취합해 문제 위치와 고칠 순서(summary.md)를 보고한다. 코드는 고치지 않는다.
argument-hint: "(인자 없음)"
allowed-tools: Agent, Read, Write, Grep, Glob, Bash(pnpm install --frozen-lockfile), Bash(pnpm list *), Bash(git status *), Bash(git rev-parse *), Bash(git branch *), Bash(date *)
---

# 전체 테스트 (메인 에이전트)

MR 전에 통과해야 하는 검사(테스트, 커버리지, ESLint, Prettier, 타입 검사, 빌드, E2E)를 서브 에이전트 4개에 나눠 동시에 실행하고, 그들이 저장한 결과 파일을 읽어 하나의 보고서로 합칩니다.
서브 에이전트는 다른 서브 에이전트를 부를 수 없으므로, 이 오케스트레이션은 반드시 메인 대화에서 실행합니다.
결과 전달은 `.claude/workspace/README.md`의 규칙을 따릅니다.

## 1. 사전 준비 (메인 에이전트가 직접)

1. 작업 디렉터리가 `frontend/allblue`인지 확인합니다.
2. `date +%Y%m%d-%H%M%S`로 실행 폴더 `.claude/workspace/test-{시각}/`을 정합니다.
3. `git rev-parse --short HEAD`, `git branch --show-current`, `git status --porcelain`으로 기준 커밋, 브랜치, dirty 여부를 구합니다.
4. 의존성을 확인합니다:
   - `node_modules`가 없거나 `pnpm list --depth 0`이 누락 패키지를 알리면 `pnpm install --frozen-lockfile`을 실행합니다.
   - `--frozen-lockfile`이 lockfile 불일치로 실패하면 서브 에이전트를 부르지 않고, `package.json`과 `pnpm-lock.yaml`이 맞지 않는다고 `summary.md`(`result: 실패`)에 적어 보고한 뒤 멈춥니다. lockfile은 직접 고치지 않습니다.
5. `<실행 폴더>/scope.md`에 공통 frontmatter(`agent: full-test`)와 다음을 씁니다.
   ```markdown
   # 검사 범위

   - 브랜치: <브랜치>
   - 기준 커밋: <commit> (커밋하지 않은 변경: 있음|없음)
   - 의존성: 정상 | 설치함
   - 주의: --fix, --write, --update, 캐시 삭제 금지. 다른 서브 에이전트가 같은 소스를 동시에 읽음.
   ```

## 2. 서브 에이전트 4개를 병렬로 호출

**한 메시지에서** Agent 도구를 네 번 호출해 동시에 실행합니다. 프롬프트는 짧게, 다음만 넣습니다.

> 실행 폴더: `.claude/workspace/test-{시각}/`. `scope.md`를 읽고 검사를 실행한 뒤 결과를 `<결과 파일>`에 저장하세요. 코드·설정은 수정하지 마세요.

| subagent_type | 하는 일                                                            | 결과 파일      |
| ------------- | ------------------------------------------------------------------ | -------------- |
| `run-tests`   | `pnpm exec vitest run --coverage` → 실패 원인 분류, 라인 커버리지  | `run-tests.md` |
| `run-lint`    | `pnpm exec eslint .`, `pnpm exec prettier --check .` → 규칙별 정리 | `run-lint.md`  |
| `run-build`   | `pnpm build`(`tsc -b && vite build`) → 타입 오류, 번들 크기        | `run-build.md` |
| `run-e2e`     | `pnpm exec playwright test` → 반응형·포커스·테마·axe 실패 분류     | `run-e2e.md`   |

- `run-e2e`는 개발 서버(5173)를 띄우고 실제 Chromium을 써서 다른 검사보다 오래 걸립니다. Chromium이 설치되지 않았으면 `실행 불가`로 돌아옵니다.

## 3. 결과 파일 읽고 취합

서브 에이전트의 응답이 아니라 **실행 폴더의 결과 파일 4개를 읽어서** 정리합니다.

1. 결과 파일이 없거나 `status`가 `실행 불가`면 그 검사는 하지 못한 것으로 기록합니다. 통과로 간주하지 않습니다.
2. 전체 상태: 하나라도 실패면 `실패`, 실패는 없고 하지 못한 검사가 있으면 `일부 미검사`, 모두 통과면 `통과`.
3. **같은 원인 묶기**: 같은 원인이 여러 검사에 걸린 경우(예: API 타입 변경으로 타입 오류와 테스트 로드 실패가 함께 남) 하나의 문제로 묶습니다.
4. **고칠 순서 정하기**:
   1. 의존성·환경 문제 (다른 검사를 막음)
   2. 타입 오류, 빌드 실패
   3. 테스트 실패 중 `코드 버그`, `명세 불일치`
   4. ESLint `react-hooks/*` (버그 가능성)
   5. E2E 실패 중 `코드 버그`, `접근성 위반`
   6. 나머지 테스트 실패(`비동기`, `환경`), 커버리지 미달, E2E `선택자`·`서버 기동`·`흔들림`
   7. 나머지 ESLint 오류
   8. Prettier (`pnpm format` 한 번으로 해결)
5. 실패 원인이 애매하면 메인 에이전트가 해당 코드나 리포트를 직접 읽고 확인한 뒤 적습니다.

## 4. summary.md 저장과 보고

`<실행 폴더>/summary.md`에 공통 frontmatter(`agent: full-test`, 그리고 `result: 통과|실패|일부 미검사`)와 아래 본문을 저장합니다. 다른 스킬(`/implement`, `/mr`)은 이 파일을 읽습니다.

```
## 전체 테스트 결과: 통과 | 실패 | 일부 미검사

| 검사 | 상태 | 요약 |
|---|---|---|
| 테스트 | 통과/실패/실행 불가 | 총 N, 실패 N |
| 커버리지 | 통과/미달 | 라인 NN.N% (기준 50%) |
| ESLint | 통과/실패/실행 불가 | 오류 N, 경고 N |
| Prettier | 통과/실패 | 불일치 N파일 |
| 타입 검사 | 통과/실패 | 오류 N |
| 빌드 | 성공/실패/미실행 | JS NkB (gzip NkB) |
| E2E | 통과/실패/실행 불가 | 총 N, 실패 N, 흔들림 N |

- 검사한 코드: <브랜치> @ <commit>, 커밋하지 않은 변경 있음/없음

### 고칠 순서
1. **요약** — [파일:줄](경로:줄) (검사: 테스트/ESLint/타입/빌드/E2E)
   원인 … / 해결 방향 …

### 검사하지 못한 것
- 이유와 함께

### 리포트
- coverage/index.html
- playwright-report/index.html (E2E)
- 상세: <실행 폴더>/run-*.md, <실행 폴더>/eslint.json
```

- 사용자에게는 같은 내용을 보여 줍니다. 모두 통과하면 표와 한 줄 결론, 실행 폴더 경로만 보고합니다.
- 코드는 고치지 않습니다. 끝에 "1번부터 고칠까요?"처럼 다음 행동을 한 가지만 제안합니다.
