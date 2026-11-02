---
name: harness
description: ALL Blue 프론트엔드의 Claude Code 하네스(스킬, 서브 에이전트, 경로별 규칙, 훅, settings.json 권한)를 새로 만들거나 고친다. 사용자가 "스킬 만들어줘", "에이전트 추가해줘", "훅 추가해줘", "하네스 고쳐줘", "규칙 파일 써줘"처럼 하네스 작성을 요청하면 사용한다. 현재 하네스 확인 → 설계(plan.md)와 사용자 승인 → 기존 형식대로 작성 → 연결 문서(CLAUDE.md 표, workspace README) 갱신 → review-harness 서브 에이전트로 검증·수정 → 보고(report.md) 순서로 진행한다. 커밋과 push는 하지 않는다.
argument-hint: "[만들거나 고칠 하네스 설명]"
allowed-tools: Agent, AskUserQuestion, Read, Write, Edit, Grep, Glob, Bash(node --check *), Bash(node .claude/hooks/*), Bash(pnpm format:check), Bash(git status *), Bash(git diff *), Bash(git log *), Bash(git rev-parse *), Bash(git branch *), Bash(date *)
---

# 하네스 작성 (메인 에이전트)

하네스는 이 프로젝트에서 Claude Code가 따르는 장치(스킬, 서브 에이전트, 경로별 규칙, 훅, 권한, CLAUDE.md)입니다. 새 하네스는 기존 하네스와 같은 형식·문체·결과 전달 규칙을 따라야 다른 스킬과 함께 동작합니다.
결과 전달은 `.claude/workspace/README.md` 규칙을 따릅니다. 실행 폴더: `.claude/workspace/harness-{date +%Y%m%d-%H%M%S}/`

## 0. 무엇으로 만들지 고르기

요청을 아래 중 어디에 둘지 먼저 정합니다. 같은 내용을 두 곳에 쓰지 않습니다.

- **스킬** (`.claude/skills/<이름>/SKILL.md`): 사용자가 `/이름`이나 요청 문구로 시작하는 작업 흐름. 서브 에이전트 여러 개를 부르고 결과를 취합해야 하면 반드시 스킬입니다(서브 에이전트는 다른 서브 에이전트를 부를 수 없습니다).
- **서브 에이전트** (`.claude/agents/<이름>.md`): 한 관점·한 검사만 맡는 독립 작업. 컨텍스트를 분리하고 결과 파일 하나만 남깁니다.
- **경로별 규칙** (`.claude/rules/<이름>.md`): 특정 경로의 파일을 다룰 때 지킬 코드 규칙. 절차가 아니라 규칙만 씁니다.
- **훅** (`.claude/hooks/*.mjs` + `settings.json`의 `hooks`): 모델의 판단에 맡기면 안 되는 것(차단, 사용자 확인, 자동 포맷).
- **권한** (`settings.json`의 `permissions`): 자주 쓰는 안전한 명령은 `allow`, 의존성·설정 변경은 `ask`, 시크릿·push·lockfile은 `deny`.
- **CLAUDE.md**: 모든 작업에 항상 필요한 짧은 사실. 특정 경로에서만 필요하면 규칙 파일로 옮깁니다.

## 1. 현재 하네스 확인 → scope.md

1. `git rev-parse --short HEAD`, `git branch --show-current`, `git status --porcelain`으로 기준 커밋, 브랜치, dirty 여부를 구합니다.
2. `.claude/` 아래 파일(`workspace/` 제외)을 Glob으로 모으고, 요청과 관련된 하네스와 `CLAUDE.md`의 "Claude Code 하네스" 절, `.claude/workspace/README.md`의 표, `.claude/settings.json`을 읽습니다.
3. 이름이나 역할이 겹치는 하네스가 있으면 새로 만들지 않고 기존 것을 고치는 방향을 먼저 제안합니다.
4. 백엔드(`../../backend/allblue/.claude/`)에 같은 이름의 하네스가 있으면 형식을 맞추는 참고로 읽습니다. 이 스킬은 프론트엔드 파일만 고칩니다. 양쪽에 같은 변경이 필요하면 보고서 "남은 일"에 적습니다.
5. 요청이 모호해서 종류(스킬/에이전트/규칙/훅)나 흐름이 갈리면 `AskUserQuestion`으로 한 번에 묻습니다.
6. `<실행 폴더>/scope.md`에 공통 frontmatter(`agent: harness`)와 요청 요약, 관련 기존 하네스 목록, 고를 종류와 이유를 씁니다.

## 2. 설계 → plan.md → 사용자 승인

`<실행 폴더>/plan.md`에 공통 frontmatter와 다음을 씁니다.

```markdown
# 하네스 계획: <한 줄 목표>

## 만들 것·고칠 것

- 종류 — 경로 — 역할 (예: 서브 에이전트 — .claude/agents/run-build.md — 타입 검사·빌드 결과 정리)

## 흐름

- 누가 무엇을 부르는지, 실행 폴더 종류 이름, 주고받는 파일 이름 (예: /full-test → run-build → test-{시각}/run-build.md → summary.md)

## 권한

- 스킬 allowed-tools, 에이전트 tools·model, settings.json 변경 (없으면 "없음")

## 연결 문서

- CLAUDE.md 하네스 표·가드레일, workspace README 표, launch.json에서 바꿀 곳

## 검증 방법

- review-harness 검증, 훅이면 차단해야 할 입력과 통과해야 할 입력 예시

## 범위 밖

- 이번에 하지 않는 것
```

계획을 사용자에게 보여 주고 **승인을 받은 뒤에만** 작성합니다.

## 3. 작성

### 공통

- 한국어로, "~합니다" 문체로 짧게 씁니다. 일반론이 아니라 이 프로젝트의 실제 경로, 명령(`package.json` scripts), 도메인(SSE `state` 0.5초, 통신 명세, KST 시각)을 씁니다.
- 본문이 언급하는 파일, 명령, 에이전트 이름, `launch.json` 구성은 실제로 있는 것만 씁니다.
- 각 하네스에 `하지 않을 것`을 둡니다. 특히 검사 에이전트는 결과를 바꾸는 옵션(`--fix`, `--write`, `--update`, 캐시 삭제)을 쓰지 않게 적습니다.
- `.claude/workspace` 밖의 하네스 파일도 Prettier 검사 대상입니다. 수정한 파일은 훅이 포맷하고, 마지막에 `pnpm format:check`로 확인합니다.

### 스킬

```markdown
---
name: <폴더 이름과 같은 kebab-case>
description: ALL Blue 프론트엔드 <대상> <하는 일>. 사용자가 "…", "…"처럼 요청하면 사용한다. <흐름 요약>. <하지 않는 것>.
argument-hint: "<인자 설명> (생략하면 …)"
allowed-tools: <본문에서 실제로 쓰는 도구만. Bash는 명령 패턴으로 좁혀서>
---
```

- `description`은 자동 호출 판단의 근거입니다. 사용자가 실제로 쓸 요청 문구를 2~4개 넣습니다.
- 본문 순서: `# 제목 (메인 에이전트)` → 실행 폴더 → 준비 → `scope.md` → 서브 에이전트 병렬 호출(한 메시지에서) → 결과 파일 읽고 검증·취합 → `summary.md` 저장 → 보고. 끝에 다음 행동을 한 가지만 제안합니다.
- 서브 에이전트 호출 프롬프트에는 실행 폴더 경로와 결과 파일 이름만 넣습니다. 나머지는 `scope.md`에 씁니다.
- 결과 파일이 없거나 `status`가 `실행 불가`이면 통과로 간주하지 않는다는 규칙을 넣습니다.
- 보조 스크립트·참고 문서는 스킬 폴더 안(`scripts/`, `references/`)에 두고 본문에서 경로로 가리킵니다.

### 서브 에이전트

```markdown
---
name: <파일 이름과 같게>
description: ALL Blue 프론트엔드 <무엇을> <관점>에서만 <하는> 서브 에이전트. <스킬 이름> 스킬이 .claude/workspace 실행 폴더 경로와 함께 호출하며, scope.md를 읽고 결과를 <이름>.md로 저장한다. 코드를 고치지 않는다.
tools: Read, Grep, Glob, Bash, Write
model: inherit
---
```

- `model`: 판단이 필요한 리뷰·분석은 `inherit`, 명령을 돌리고 결과를 정리하는 일은 `sonnet`.
- `tools`는 최소로 줍니다. `Write`는 결과 파일용이고, 코드를 고치는 에이전트가 아니면 `Edit`을 주지 않습니다. 브라우저가 필요하면 `mcp__Claude_Browser__*` 도구를 이름으로 나열합니다.
- 본문 순서: 역할 한 줄과 다른 에이전트가 맡는 범위 → `## 입력`(scope.md 읽기) → `## 볼 것` 또는 `## 실행 순서` → `## 하지 않을 것` → `## 출력 형식`(공통 frontmatter, 결과 파일 경로, 한 줄 최종 응답, 항목 형식, `확인한 파일:`).

### 경로별 규칙

```markdown
---
name: <이름>
description: <어떤 파일을 다룰 때> 따르는 규칙
paths:
  - "src/<경로>/**"
---
```

- `paths`가 실제 디렉터리 구조(`CLAUDE.md`의 디렉터리 구조)와 맞는지 확인합니다.

### 훅

- Node ESM(`.mjs`)으로, `node:` 내장 모듈만 씁니다. 맨 위 주석에 이벤트·matcher와 무엇을 막는지 적습니다.
- stdin JSON을 읽고, 막을 때는 `hookSpecificOutput.permissionDecision`을 `deny` 또는 `ask`로, `permissionDecisionReason`에 이유와 대안을 한국어로 씁니다. 해당하지 않으면 아무것도 출력하지 않고 `exit 0`.
- 파일 도구로 막은 것을 셸 명령으로 우회할 수 있으면 `guard-shell-commands.mjs`에도 규칙을 추가합니다.
- `settings.json`에 matcher, `node "$CLAUDE_PROJECT_DIR/.claude/hooks/<파일>"`, `timeout`, 한국어 `statusMessage`로 등록합니다.
- 정규식은 좁게 씁니다. 오탐이 정상 작업을 막으면 안 됩니다.

### 권한과 연결 문서

- `Bash(*)`, `Bash(pnpm *)`처럼 넓은 패턴을 `allow`에 넣지 않습니다. 기존 `deny`(시크릿, lockfile, `git push`)를 지우거나 약하게 하려면 사용자에게 먼저 확인합니다.
- 새 스킬은 `CLAUDE.md`의 "Claude Code 하네스" 표에, 새 실행 폴더 종류는 `.claude/workspace/README.md` 표에 추가합니다. 가드레일이 바뀌면 `CLAUDE.md`의 가드레일 목록도 고칩니다.

## 4. 검증 (최대 2회)

1. `review-harness` 서브 에이전트를 부릅니다.
   > 실행 폴더: `.claude/workspace/harness-{시각}/`. `scope.md`와 `plan.md`를 읽고 하네스를 검증한 뒤 결과를 `review-harness.md`에 저장하세요. 하네스 파일은 수정하지 마세요.
2. `review-harness.md`를 읽고 `높음`·`중간`을 고친 뒤 다시 부릅니다. 2회 안에 `높음`이 남으면 멈추고 보고합니다.
3. 훅을 만들거나 고쳤으면 직접 실행해 봅니다.
   - `node --check .claude/hooks/<파일>`로 문법을 확인합니다.
   - 입력 JSON을 `<실행 폴더>/hook-cases/<번호>.json`으로 Write하고 `node .claude/hooks/<파일> < <실행 폴더>/hook-cases/<번호>.json`으로 실행합니다. 막아야 할 입력과 통과해야 할 입력을 각각 1개 이상 둡니다.
4. `pnpm format:check`를 돌립니다. `node_modules`가 없어 못 돌렸으면 그 사실을 기록합니다.

## 5. 보고 → report.md

`<실행 폴더>/report.md`에 공통 frontmatter(`agent: harness`, `result: 완료|부분 완료|중단`)와 다음을 저장하고, 같은 내용을 사용자에게 보고합니다.

```markdown
## 하네스 작성 결과: 완료 | 부분 완료 | 중단

### 만든 것·고친 것

- 경로 — 한 줄 설명

### 사용법

- `/이름 [인자]` — 언제 쓰는지

### 검증

- review-harness: <회차, 남은 항목>
- 훅 실행: 입력 → 기대 → 실제 (훅이 없으면 "해당 없음")
- Prettier: 통과 | 실패 | 미실행(이유)

### 남은 일

- 백엔드에도 필요한 변경, 사용자가 결정할 것
```

- 새 스킬·에이전트는 Claude Code를 다시 시작해야 목록에 뜰 수 있다고 안내합니다.
- 커밋과 push는 하지 않습니다. 끝에 다음 행동을 한 가지만 제안합니다(예: "새 스킬을 한 번 실행해 볼까요?").

## 하지 않을 것

- 사용자 확인 없이 품질 기준을 낮추는 변경(ESLint 규칙 끄기, 커버리지 기준 낮추기, `deny` 삭제, 훅 해제).
- `.env` 계열 파일을 읽거나 하네스가 읽게 만드는 것.
- 백엔드나 저장소 루트의 파일 수정.
