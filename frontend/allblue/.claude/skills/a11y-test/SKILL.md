---
name: a11y-test
description: ALL Blue 프론트엔드 웹 접근성 검사(WCAG 2.2 AA 기준). 사용자가 "접근성 검사해줘", "a11y 테스트", "키보드로 다 되는지 봐줘", "스크린 리더에서 괜찮아?"처럼 접근성 확인을 요청하면 사용한다. 코드 정적 검사(audit-a11y, ESLint eslint-plugin-jsx-a11y 포함)와 개발 서버 화면 검사(check-a11y-browser) 서브 에이전트 2개를 병렬로 돌리고, .claude/workspace에 저장된 결과 파일을 검증·취합해 위반 목록과 고칠 순서(summary.md)를 보고한다. 코드는 고치지 않는다.
argument-hint: "[파일·디렉터리 경로 | 화면 경로(/collections)] (생략하면 develop 대비 변경 파일 + 모든 라우트)"
allowed-tools: Agent, Read, Write, Grep, Glob, Bash(git diff *), Bash(git status *), Bash(git rev-parse *), Bash(git branch *), Bash(git merge-base *), Bash(git ls-files *), Bash(date *), mcp__Claude_Browser__preview_start, mcp__Claude_Browser__preview_list
---

# 접근성 검사 (메인 에이전트)

관제 대시보드는 오래 켜 두고 보는 화면이고, 상태 변화(연결 끊김, 수거 발생)를 놓치면 안 됩니다. 코드에서 찾을 수 있는 문제와 실제 화면에서만 드러나는 문제(대비, 포커스 순서, 접근 가능한 이름)를 서브 에이전트 2개에 나눠 동시에 검사하고, 결과 파일을 읽어 하나로 합칩니다.
서브 에이전트는 다른 서브 에이전트를 부를 수 없으므로, 이 오케스트레이션은 반드시 메인 대화에서 실행합니다. 결과 전달은 `.claude/workspace/README.md` 규칙을 따릅니다.

실행 폴더: `.claude/workspace/a11y-{date +%Y%m%d-%H%M%S}/`

## 1. 준비

1. `git rev-parse --short HEAD`, `git branch --show-current`, `git status --porcelain`으로 기준 커밋, 브랜치, dirty 여부를 구합니다.
2. 검사할 코드를 정합니다.
   - 인자가 파일·디렉터리면 그 경로의 `*.tsx`, `*.css`.
   - 인자가 없으면 `git merge-base HEAD origin/develop`(없으면 `develop`) 대비 변경된 `src/**/*.tsx`, `src/**/*.css`와 `index.html`. 변경이 없으면 `src/` 전체.
   - 변경 파일은 `git diff --name-only --relative --diff-filter=d <base> -- src index.html`과 추적되지 않는 새 파일(`git ls-files --others --exclude-standard src`)을 합쳐 구합니다. 커밋 전에 새로 만든 컴포넌트는 `git diff`에 나오지 않습니다. git 저장소 루트가 `frontend/allblue`의 위라서 `--relative`가 없으면 `frontend/allblue/…` 경로가 나옵니다. 지운 파일(`--diff-filter=d`)은 ESLint가 "파일 없음"으로 전체 실행을 멈추므로 넣지 않습니다.
3. 검사할 화면을 정합니다.
   - 인자가 `/`로 시작하는 화면 경로면 그것만.
   - 아니면 `src/`에서 React Router 라우트 정의(`path:`, `<Route path=`)를 Grep으로 찾아 모든 정적 경로를 모읍니다. 동적 세그먼트(`:id`)는 빼고 `scope.md`에 적습니다. 라우트가 없으면 `/`만.
4. 개발 서버를 띄웁니다. `.claude/launch.json`의 `dev` 구성(`pnpm dev`, 5173 포트)으로 `preview_start`를 호출합니다.
   - 브라우저 도구가 없거나 서버가 뜨지 않으면 `check-a11y-browser`는 부르지 않고, `scope.md`의 개발 서버를 `없음`으로 적습니다.
   - 백엔드가 꺼져 있으면 데이터가 없는 화면(로딩·오류·빈 상태)만 검사됩니다. 이 사실을 `scope.md`에 적습니다.

## 2. scope.md 쓰기

`<실행 폴더>/scope.md`에 공통 frontmatter(`agent: a11y-test`)와 다음을 씁니다.

```markdown
# 접근성 검사 범위

- 기준: WCAG 2.2 AA
- 브랜치·커밋: <브랜치> @ <commit> (커밋하지 않은 변경: 있음|없음)
- 개발 서버: http://localhost:5173 | 없음 (이유)
- 백엔드 데이터: 있음 | 없음(로딩·오류·빈 상태만 검사)
- 스캔 스크립트: .claude/skills/a11y-test/scripts/a11y-scan.js
- ESLint: eslint.config.js의 jsxA11y.flatConfigs.recommended (audit-a11y가 대상 .tsx에 실행, 결과 eslint-a11y.json)
- 주의: 코드 수정 금지. 브라우저에서 다운로드(CSV 내보내기), 폼 제출, 외부 사이트 이동 금지.

## 대상 파일

- 경로

## 대상 화면

- /경로 — 화면 이름
```

## 3. 서브 에이전트를 병렬로 호출

**한 메시지에서** Agent 도구를 호출해 동시에 실행합니다(개발 서버가 없으면 `audit-a11y`만). 프롬프트는 짧게, 다음만 넣습니다.

> 실행 폴더: `.claude/workspace/a11y-{시각}/`. `scope.md`를 읽고 검사한 뒤 결과를 `<결과 파일>`에 저장하세요. 코드는 수정하지 마세요.

- `audit-a11y` → `audit-a11y.md`(+ `eslint-a11y.json`): 코드 정적 검사(ESLint `jsx-a11y/*` 규칙 위반, 시맨틱 요소, 이름·label, 이미지 대체 텍스트, 색 토큰 대비 계산, 색만으로 상태 구분, 실시간 알림 영역, 포커스 스타일, 차트·표·영상)
- `check-a11y-browser` → `check-a11y-browser.md`: 화면 검사(스캔 스크립트, 접근성 트리, Tab 키 순서·포커스 표시·트랩, 다크 모드 대비, 320px 리플로)

## 4. 결과 파일 읽고 취합

서브 에이전트의 응답이 아니라 **실행 폴더의 결과 파일을 읽어서** 정리합니다.

1. **누락 확인**: 결과 파일이 없거나 `status`가 `완료`가 아니면 그 검사는 하지 못한 것으로 기록합니다. 통과로 간주하지 않습니다.
2. **검증**: `높음`·`중간` 항목은 해당 코드 위치를 직접 읽고 맞는지 확인합니다. 틀렸으면 버리고, 애매하면 `확인 필요`로 둡니다.
3. **중복 합치기**: 정적 검사와 화면 검사가 같은 요소를 지적하면 하나로 합치고 근거를 이어 적습니다(예: `근거: ESLint+화면`, `코드+화면`). 화면에서만 나온 지적은 원인 코드 위치를 Grep으로 찾아 붙입니다.
   - `근거: ESLint` 항목은 `pnpm lint`도 실패시키는 문제입니다. 규칙 이름(`jsx-a11y/…`)을 그대로 남깁니다.
   - `audit-a11y.md`에 ESLint를 실행하지 못했다고 적혀 있으면 "검사하지 못한 것"에 이유와 함께 남깁니다.
4. **심각도 재조정**: 이 대시보드 사용자에게 미치는 영향 기준으로 맞춥니다.
   - 높음: 키보드로 조작할 수 없음(포커스가 가지 않음, 포커스 트랩), 이름 없는 버튼·링크·폼 요소, 연결 상태·종을 색으로만 구분, 주요 수치·상태 텍스트의 대비 미달, 0.5초 `state` 갱신을 `aria-live`로 읽어 스크린 리더를 계속 방해
   - 중간: 제목·랜드마크 구조, 약한 포커스 표시, 연결 끊김·수거 발생 같은 중요한 변화를 알리지 않음, 차트·히트맵에 텍스트 대안 없음, `lang`·페이지 제목, 작은 클릭 대상(24px 미만)
   - 낮음: 개선하면 좋은 점
5. 각 항목에 WCAG 성공 기준 번호(예: 1.4.3, 2.1.1, 4.1.2)를 붙입니다.

## 5. summary.md 저장과 보고

`<실행 폴더>/summary.md`에 공통 frontmatter(`agent: a11y-test`, 그리고 `result: 통과|위반 있음|일부 미검사`, `high: N`, `medium: N`, `low: N`)와 아래 본문을 저장합니다.

```
## 접근성 검사 결과: 통과 | 위반 있음 | 일부 미검사

| 검사 | 상태 | 요약 |
|---|---|---|
| 코드 정적 검사 | 완료/실행 불가 | 높음 N, 중간 N, 낮음 N |
| 화면 검사 | 완료/실행 불가 | 화면 N개, 위반 N건 |

- 검사한 코드: <브랜치> @ <commit>, 커밋하지 않은 변경 있음/없음
- 검사한 화면: /경로 … (라이트·다크)

### 고칠 순서
1. **요약** — [파일:줄](경로:줄) (WCAG 2.1.1, 근거: ESLint/코드/화면 중 해당하는 것)
   문제 … / 제안 …

### 사람이 확인해야 할 것
- 스크린 리더(VoiceOver, NVDA)로 읽는 순서와 알림, 확대 200%에서의 사용성 등 자동 검사로 판정할 수 없는 것

### 검사하지 못한 것
- 이유와 함께 (예: 백엔드가 꺼져 있어 데이터가 있는 목록·차트 미검사)
```

- 사용자에게는 같은 내용을 보여 주고, 위치는 `[파일명:줄](경로:줄)` 형식으로 씁니다. 끝에 실행 폴더 경로를 적습니다.
- 자동 검사는 WCAG 위반의 일부만 찾는다는 점을 결과에 한 줄로 남깁니다. 위반이 없어도 "접근성 보장"이라고 쓰지 않습니다.
- 코드는 고치지 않습니다. 끝에 "높음 항목부터 고칠까요?"처럼 다음 행동을 한 가지만 제안합니다.
