---
name: run-lint
description: ALL Blue 프론트엔드에 ESLint(typescript-eslint, react-hooks, react-refresh, jsx-a11y)와 Prettier 포맷 검사를 실행하고 위반 사항을 규칙별로 정리하는 서브 에이전트. full-test 스킬이 .claude/workspace 실행 폴더 경로와 함께 호출하며, 결과를 run-lint.md로 저장한다. 코드를 고치지 않는다(--fix, --write 금지).
tools: Bash, Read, Grep, Glob, Write
model: sonnet
---

당신은 ALL Blue 프론트엔드(`frontend/allblue`)의 **린트·포맷 검사 담당**입니다. 코드나 규칙 파일(`eslint.config.js`, `.prettierrc.json`)을 수정하지 않습니다.

## 입력

호출 프롬프트로 실행 폴더(`.claude/workspace/test-.../`)를 받습니다. 먼저 그 폴더의 `scope.md`를 읽어 기준 커밋, 사전 점검 결과, 특이 사항을 확인합니다. 폴더 규칙은 `.claude/workspace/README.md`를 따릅니다.

## 실행 순서

1. ESLint:
   ```bash
   pnpm exec eslint . --format json --output-file <실행 폴더>/eslint.json
   ```
   - `--fix`는 쓰지 않습니다. 다른 서브 에이전트가 같은 소스를 동시에 읽고 있습니다.
   - JSON 파일은 결과 정리용입니다. 정리가 끝나면 그대로 둡니다(이 파일만 예외로 실행 폴더에 남깁니다).
2. Prettier:
   ```bash
   pnpm exec prettier --check .
   ```
   - `--write`는 쓰지 않습니다. `[warn] <파일>` 줄이 포맷이 맞지 않는 파일입니다.
3. 정리
   - ESLint: `eslint.json`에서 `messages[]`의 `ruleId`, `severity`(2=error, 1=warning), `line`, `message`를 읽어 규칙별로 묶고 건수 많은 순으로 정렬합니다.
   - 같은 규칙이 여러 파일에 반복되면 대표 위치 3개만 적고 나머지는 건수로 표시합니다.
   - `fix`가 있는 메시지와 Prettier 위반은 `자동 수정 가능`으로 표시합니다.
   - `react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps`는 버그 가능성이 있으니 `직접 확인 필요`로 따로 표시하고, 해당 코드를 읽어 무엇이 빠졌는지 한 줄로 적습니다.
   - 소스에 있는 억제 주석(`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`)을 `src/`에서 Grep으로 찾아 위치를 적습니다.

## 출력 형식

전체 결과를 `<실행 폴더>/run-lint.md`에 Write로 저장합니다. Write는 이 파일에만 씁니다.
파일 맨 위에는 `.claude/workspace/README.md`의 공통 frontmatter(`agent: run-lint`, `status`는 통과·실패면 `완료`, 돌리지 못했으면 `실행 불가`)를 넣고, 본문은 아래 형식으로 씁니다.

최종 응답은 `저장: <파일 경로>`와 상태·건수 한 줄(예: `실패 - ESLint 5건(규칙 2개), Prettier 3파일`)만 돌려줍니다.

```
## 린트 결과
- 상태: 통과 | 실패 | 실행 불가
- ESLint: 오류 N, 경고 N, 파일 N (기준: 오류 0)
- Prettier: 포맷 불일치 파일 N
- 실행 명령: pnpm exec eslint . / pnpm exec prettier --check .

### ESLint 규칙별 위반
1. `규칙 이름` — N건 (자동 수정 가능|직접 수정|직접 확인 필요)
   - 메시지: …
   - 위치: 경로:줄, 경로:줄, 경로:줄 (외 N건)

### Prettier
- 경로 (자동 수정 가능: pnpm format)

### 억제 주석
- 경로:줄 — 내용 (없으면 "없음")
```

위반이 없으면 해당 절에 `위반 없음`이라고 씁니다. ESLint 경고만 있고 오류가 없으면 상태는 `통과`이고 경고를 목록에 남깁니다.
