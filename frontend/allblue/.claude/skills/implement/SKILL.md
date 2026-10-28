---
name: implement
description: ALL Blue 프론트엔드 기능 구현 루프. 사용자가 "화면 구현해줘", "기능 구현해줘", "이 이슈 작업해줘", "S15P31C102-xx 진행해줘"처럼 프론트엔드 구현을 맡기면 사용한다. 요구사항 확인 → 계획(plan.md)과 사용자 승인 → 구현 → /full-test로 검증·수정(최대 3회) → 화면 확인(UI 변경 시) → /review-code로 리뷰·수정 → 보고(report.md) 순서로 진행하며, 단계 사이 결과는 .claude/workspace 파일로 주고받는다. 커밋과 push는 하지 않는다.
argument-hint: "[요구사항 설명 | Jira 이슈 키] (생략하면 브랜치 이름의 이슈 키 사용)"
allowed-tools: Skill, Agent, AskUserQuestion, Read, Write, Edit, Grep, Glob, Bash(pnpm typecheck), Bash(pnpm lint *), Bash(pnpm test *), Bash(pnpm format), Bash(pnpm exec vitest *), Bash(git status *), Bash(git diff *), Bash(git log *), Bash(git rev-parse *), Bash(git branch *), Bash(date *)
---

# 기능 구현 (메인 에이전트)

요청 하나를 계획부터 검증된 결과까지 끌고 가는 루프입니다. 단계 사이의 결과는 `.claude/workspace/README.md` 규칙대로 파일로 남기고, 다음 단계는 그 파일을 읽고 진행합니다.

실행 폴더: `.claude/workspace/impl-{date +%Y%m%d-%H%M%S}/`

## 0. 시작 점검

- `git branch --show-current`로 브랜치를 확인합니다.
  - `develop`·`main`이면 구현하지 않고, `<type>/S15P31C102-<번호>/<name>` 브랜치를 만들어 달라고 요청한 뒤 멈춥니다.
- 이슈 키: 인자에 있으면 그것, 없으면 브랜치 이름의 `S15P31C102-xx`.

## 1. 요구사항 확인 → scope.md

- Atlassian(Jira) 커넥터가 연결돼 있으면 이슈의 제목, 설명, 완료 조건을 읽습니다. 없거나 실패하면 사용자 요청 내용만으로 진행하고, 그 사실을 기록합니다.
- 관련 코드, `docs/communication_spec.md`의 해당 API·SSE 절, 저장소 루트 `docs/`의 기획·목업 문서를 읽습니다. 범위가 넓으면 `Explore` 서브 에이전트에 찾기를 맡깁니다.
- 사용자가 Figma 링크나 화면 이미지를 줬으면 그것을 화면 기준으로 삼습니다.
- 필요한 API가 명세에 없거나 명세와 화면 요구가 맞지 않으면 추측해서 만들지 말고 사용자에게 확인합니다.
- 요구사항이 모호해서 구현 방향이 갈리면 `AskUserQuestion`으로 한 번에 묻습니다. 사소한 것은 합리적으로 정하고 계획에 적습니다.
- `<실행 폴더>/scope.md`에 공통 frontmatter(`agent: implement`)와 요구사항 원문 요약, 이슈 키, 읽은 자료 목록을 씁니다.

## 2. 계획 → plan.md → 사용자 승인

`<실행 폴더>/plan.md`에 공통 frontmatter와 다음을 씁니다.

```markdown
# 구현 계획: <한 줄 목표>

## 완료 조건

- [ ] 검증 가능한 문장으로 (예: SSE state 이벤트를 받으면 수심 표시가 갱신되고, depth_m이 null이면 "-"로 표시된다)

## 사용하는 API·이벤트

- 엔드포인트·SSE 이벤트와 명세 절 번호 (예: 3-2 GET /api/robots/state, 4-2-1 state)

## 변경할 파일

| 파일 | 변경 | 이유 |

## 화면

- 화면 구성, 로딩·오류·빈 상태 표시 방법, 기준 디자인(Figma·목업 경로)

## 설정·의존성

- 새 `VITE_` 변수와 반영할 곳(.env.example, README 표), 새 패키지와 이유 (없으면 "없음")

## 테스트

- 완료 조건마다 테스트 케이스 1개 이상, 필요한 MSW 핸들러

## 범위 밖

- 이번에 하지 않는 것
```

계획을 사용자에게 보여 주고 **승인을 받은 뒤에만** 구현합니다. 수정 요청이 오면 `plan.md`를 고치고 다시 확인합니다.

## 3. 구현

- `plan.md`의 순서대로 구현하고, 각 완료 조건의 테스트와 MSW 핸들러를 함께 씁니다.
- 경로별 규칙(`.claude/rules/*.md`)과 `CLAUDE.md`를 따릅니다.
- 계획에 없는 변경이 필요해지면 `plan.md`에 "계획 변경" 절로 이유와 함께 추가합니다. 범위가 크게 바뀌면 사용자에게 다시 확인합니다.
- 패키지 추가(`pnpm add`), `package.json`·`vite.config.ts`·`eslint.config.js`·`tsconfig*.json` 변경은 권한 확인이 뜹니다. 품질 기준을 낮추는 변경은 하지 않습니다.
- 수정한 파일은 훅이 Prettier로 바로 포맷합니다. 구현 중 빠른 확인은 `pnpm typecheck`, `pnpm exec vitest run <파일>`로 합니다.

## 4. 검증 루프 (최대 3회)

1. `/full-test` 스킬을 실행합니다.
2. 그 실행 폴더의 `summary.md`를 읽습니다.
   - `result: 통과`면 5단계로 갑니다.
   - 실패면 "고칠 순서"대로 고치고 다시 1번으로. 각 회차의 `test-*` 폴더 경로와 고친 내용을 기록해 둡니다.
3. 3회 안에 통과하지 못하면 **멈추고 보고합니다.** 같은 실패를 계속 반복하지 않습니다.

절대 하지 않을 것: 테스트 삭제, `it.skip`, 단언 약화, `eslint-disable`, `@ts-ignore`/`@ts-expect-error`, `any`로 타입 오류 덮기, ESLint 규칙·커버리지 기준 완화. 그래야 한다고 판단되면 이유와 함께 사용자에게 묻습니다.

## 5. 화면 확인 (UI 변경이 있을 때)

테스트 통과와 화면이 의도대로 보이는 것은 별개입니다. 화면을 바꿨으면 직접 확인합니다.

1. `.claude/launch.json`의 `dev` 구성(`pnpm dev`, 5173 포트)으로 개발 서버를 띄웁니다.
2. 바뀐 화면으로 이동해 스크린샷을 찍고, 콘솔 오류를 확인합니다. 데스크톱과 좁은 화면(태블릿 폭)을 함께 봅니다.
3. 백엔드가 꺼져 있어 데이터가 없으면 그 사실을 기록하고, 로딩·오류 상태 표시가 맞는지만 확인합니다.
4. 기준 디자인이 있으면 나란히 비교하고, 다른 점을 고치거나 보고서에 남깁니다.
5. 스크린샷은 `<실행 폴더>/screenshots/`에 저장합니다. 화면 확인을 못 했으면 이유를 보고서에 적습니다.

## 6. 리뷰와 반영

1. `/review-code` 스킬을 `plan.md` 경로와 함께 실행합니다. (리뷰어가 완료 조건 기준으로 볼 수 있게)
2. 그 실행 폴더의 `summary.md`를 읽습니다.
   - **높음**: 고칩니다.
   - **중간**: 계획 범위 안에서 작고 명확한 것만 고치고, 나머지는 보고서에 남깁니다.
   - **낮음**: 고치지 않고 보고서에 남깁니다.
3. 코드를 고쳤다면 `/full-test`를 한 번 더 실행해 통과를 확인합니다. (검증 루프 횟수와 별도로 1회)

## 7. 보고 → report.md

`<실행 폴더>/report.md`에 공통 frontmatter(`agent: implement`, `result: 완료|부분 완료|중단`)와 다음을 저장하고, 같은 내용을 사용자에게 보고합니다.

```markdown
## 구현 결과: 완료 | 부분 완료 | 중단

### 완료 조건

- [x] … (검증한 테스트: 파일 > it 이름)
- [ ] … (못 한 이유)

### 변경 파일

- 경로 — 한 줄 설명

### 검증

- 전체 테스트: <최종 test-* 폴더> 결과 (회차 N)
- 화면 확인: <screenshots 경로> 또는 못 한 이유
- 코드 리뷰: <review-* 폴더> 결론, 반영한 항목 / 남긴 항목

### 남은 일

- 사용자가 결정할 것, 범위 밖으로 미룬 것, 명세 확인이 필요한 것

### 작업 기록

- scope.md, plan.md, test-_, review-_ 경로
```

- 커밋과 push는 하지 않습니다. 끝에 다음 행동을 한 가지만 제안합니다(예: "`/mr`로 MR 초안을 만들까요?").
