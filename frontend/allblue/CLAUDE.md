# ALL Blue Frontend

수중 로봇(불가사리·성게 수거)의 상태, 연결, 수거 기록, 카메라 영상을 보여 주는 모니터링 대시보드입니다.
실행 방법, 환경 변수, 스크립트 상세는 [README.md](README.md)를 참고합니다.
통신 명세와 기획 문서 같은 참고 문서 위치는 AGENTS.md에 있습니다.

@AGENTS.md

## 스택 (최신 버전 주의)

- React 19, TypeScript 6, Vite 8, Node.js 24, pnpm 12
- TanStack Query 5(서버 상태), zustand 5(클라이언트 상태), React Router 8, Tailwind CSS 4, clsx
- UI 기본 요소는 Radix UI(`radix-ui`), 클래스 합치기는 tailwind-merge(`src/lib/cn.ts`의 `cn`), 날짜는 date-fns 4 + `@date-fns/tz`, 날짜 선택은 react-day-picker, URL 검색 파라미터 상태는 nuqs, 알림 토스트는 sonner, 아이콘은 lucide-react
- Vitest 5 + Testing Library + MSW 3(jsdom), ESLint 10, Prettier 3. E2E 테스트(Playwright)는 오래 걸리고 CI에서 흔들려 쓰지 않습니다(2026-11-02 제거).
- 최신 메이저 기준으로 작성합니다. 예전 API를 쓰지 않습니다: React Router는 `react-router`(`react-router-dom` 아님), Tailwind 4는 `tailwind.config.js` 없이 CSS의 `@theme`, MSW 3은 `msw/http`·`onUnhandledFrame`. 확실하지 않으면 `node_modules`의 타입 정의를 먼저 확인합니다.

## 명령어

```bash
pnpm install          # 의존성 설치 (npm, yarn, npx 쓰지 않음)
pnpm dev              # 개발 서버 http://localhost:5173
pnpm typecheck        # 빠른 타입 검사 (tsc -b)
pnpm lint             # ESLint
pnpm format           # Prettier로 전체 포맷 (format:check는 검사만)
pnpm test             # Vitest 한 번 실행 (test:watch는 감시 모드)
pnpm test:coverage    # 테스트 + 커버리지 (라인 50% 미만이면 실패)
pnpm build            # 타입 검사 + 프로덕션 빌드
pnpm lighthouse       # 빌드 후 Lighthouse 측정 → reports/lighthouse.html (로컬 확인용, macOS·Linux 셸 기준)
pnpm lighthouse:win   # 위와 같은 측정, Windows PowerShell용 (scripts/lighthouse.ps1)
pnpm analyze          # 번들 분석 리포트 → reports/bundle.html, reports/bundle.json
pnpm perf:measure <라벨>        # Lighthouse 5회 중앙값 + 번들 크기 → reports/perf/<라벨>.json (docs/performance-measurement.md)
pnpm perf:compare <이전> <이후>  # 두 측정 결과 비교 (편차 이내 변화는 개선으로 보지 않음)
```

- 작업을 끝냈다고 보고하기 전에 `pnpm lint`, `pnpm format:check`, `pnpm test:coverage`, `pnpm build`를 돌리고 결과를 그대로 보고합니다. 실패를 숨기거나 규칙을 끄는 방식으로 통과시키지 않습니다. (`/full-test`가 이 네 가지를 한 번에 돌립니다.)
- 반응형 배치, 실제 색·폭, 포커스 이동처럼 jsdom에서 확인할 수 없는 것은 개발 서버 화면에서 직접 확인하고(`/implement` 5단계, `/responsive-test`, `/a11y-test`), 확인한 결과를 보고에 적습니다.

## 코드 규칙

- Prettier 규칙(`.prettierrc.json`): 들여쓰기 2칸, 세미콜론 사용, 큰따옴표, trailing comma. 수정한 파일은 훅이 자동으로 포맷합니다.
- ESLint 오류는 0개여야 합니다. `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `any`로 문제를 덮지 않습니다. 꼭 필요하면 이유를 주석으로 남기고 사용자에게 먼저 확인합니다(훅이 확인을 요청합니다).
- 규칙·설정 파일(`eslint.config.js`, `tsconfig*.json`, `vite.config.ts`, `.prettierrc.json`)이나 `package.json`의 기준을 완화하려면 먼저 사용자에게 확인합니다.
- 커버리지에서 `src/main.tsx`, `src/mocks/**`, `src/test/**`는 제외됩니다. 로직을 이 경로에 두지 않습니다.

### 컨벤션

- API 호출 파일 구조, 테스트 코드 구조, UI 컴포넌트(Radix UI), 날짜(date-fns), URL 상태(nuqs), 애니메이션은 [convention/CONVENTIONS.md](convention/CONVENTIONS.md)를 따릅니다. 코드를 쓰기 전에 해당 절을 확인합니다.

### 디렉터리 구조

```
src/
├── api/          # REST 클라이언트, 명세 응답 타입, query key 팩토리, TanStack Query 훅
├── realtime/     # SSE(EventSource) 연결과 이벤트 처리, WebRTC 영상
├── stores/       # zustand store (클라이언트 상태만)
├── components/   # 여러 화면에서 쓰는 UI
├── features/     # 화면 단위 (dashboard, collections, stats, connections, replay …)
├── hooks/        # 공용 훅
├── lib/          # 순수 함수 (시간 포맷, 변환)
├── mocks/        # MSW 핸들러 (명세와 같은 응답)
└── test/         # 테스트 setup, 유틸
```

- import 방향: `features` → `components`·`api`·`realtime`·`stores`·`hooks`·`lib`. 반대 방향과 `features` 끼리의 import는 하지 않습니다.
- 폴더는 필요해질 때 만듭니다. 빈 폴더를 미리 만들지 않습니다.

## 도메인 메모

- 데이터 경로: 진입 시 REST로 현재 값을 한 번 받고, 이후에는 SSE(`/api/stream`)의 `state`(0.5초), `connection`, `collection`, `ping`(2초) 이벤트로 갱신합니다. 같은 데이터를 폴링하지 않습니다.
- 시각은 서버가 ISO 8601 KST 오프셋(`+09:00`) 문자열로 줍니다. 표시도 KST 기준입니다. `"YYYY-MM-DD"`만 있는 날짜(`days[].date`, `rows[].date`)를 `new Date()`로 파싱하면 UTC 자정이 되므로 문자열 그대로 다룹니다.
- 날짜 포맷과 계산은 `src/lib/time.ts`에서 date-fns와 `@date-fns/tz`의 `TZDate`(`Asia/Seoul`)로만 합니다. date-fns 기본 함수는 브라우저 시간대를 쓰므로 컴포넌트에서 직접 부르지 않습니다. 서버 시각이 KST여도 `Date`로 바꾸면 시간대가 사라지고, 헤더 현재 시각·기간 경계(`from`/`to`)·날짜 선택기는 브라우저가 만드는 시각이라 KST 변환이 필요합니다(convention 4-2절).
- null이 정상인 값: `depth_m`, 자세 각도 `angle`(센서 이상, roll·pitch·yaw 3개가 함께 null), 히트맵 `counts[]`(아직 지나지 않은 시간대), `next_cursor`(마지막 페이지), 타임라인 `segments[].end`(진행 중).
- 연결 상태: `normal`, `delayed`, `disconnected`, 타임라인에만 `unknown`. 로봇 연결 상태(`connection` 이벤트)와 대시보드-서버 연결 상태(SSE `ping`)는 다른 것입니다.
- 수거 종: `starfish`(불가사리), `sea_urchin`(성게).
- 오류 응답은 RFC 9457 `ProblemDetails`입니다.

## 설정과 시크릿

- `.env`, `.env.local`은 읽거나 수정하지 않습니다. 새 환경 변수는 `.env.example`과 README 표에 함께 추가합니다.
- `VITE_` 변수는 빌드 결과물에 평문으로 들어갑니다. 토큰, 비밀번호, 키를 넣지 않습니다(훅이 막습니다).

## Claude Code 하네스

| 스킬                                      | 언제             | 하는 일                                                                                                                             |
| ----------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/implement [요구사항\|이슈 키]`          | 기능 구현 요청   | 계획(승인) → 구현 → `/full-test` 검증·수정(최대 3회) → 화면 확인 → `/review-code` 반영 → 보고                                       |
| `/full-test`                              | 전체 검사 요청   | 의존성 확인 후 `run-tests`, `run-lint`, `run-build` 서브 에이전트 병렬 실행 → 고칠 순서 정리                                        |
| `/review-code [대상]`                     | 코드 리뷰 요청   | `review-design`, `review-performance`, `review-completeness` 서브 에이전트 병렬 리뷰 → 검증·취합                                    |
| `/perf-measure <measure\|compare> [인자]` | 성능 측정 요청   | `analyze-bundle`(번들 구성), `run-lighthouse`(Lighthouse 중앙값)를 순서대로 실행하거나 결과 두 개를 비교 → 수치·해석·문서 초안 정리 |
| `/mr`                                     | MR 작성 요청     | 최신 검사·리뷰 결과로 GitLab MR 템플릿 초안 작성 (push는 사용자가)                                                                  |
| `/a11y-test [대상]`                       | 접근성 검사 요청 | `audit-a11y`(ESLint jsx-a11y + 코드), `check-a11y-browser`(화면) 서브 에이전트 병렬 검사 → WCAG 2.2 AA 위반·고칠 순서 정리          |
| `/jsdoc-check [대상]`                     | 주석 검사 요청   | `audit-jsdoc` 서브 에이전트(스캔 스크립트 + 코드 비교)로 JSDoc 누락·틀린 태그·동작과 다른 설명 검사 → 고칠 목록 정리                |
| `/responsive-test [대상]`                 | 반응형 검사 요청 | `audit-responsive`(코드), `check-responsive-browser`(뷰포트별 화면) 서브 에이전트 병렬 검사 → 깨지는 폭·고칠 순서 정리              |
| `/harness [설명]`                         | 하네스 작성 요청 | 설계(승인) → 스킬·에이전트·규칙·훅 작성 → `review-harness` 검증·수정(최대 2회) → 보고                                               |

- 정의 위치: 에이전트 `.claude/agents/*.md`, 스킬 `.claude/skills/*/SKILL.md`(보조 스크립트는 스킬 폴더의 `scripts/`, 사람도 쓰는 성능 측정 스크립트는 `scripts/perf/`), 경로별 규칙 `.claude/rules/*.md`(해당 경로 파일을 다룰 때만 로드), 개발 서버 실행 구성 `.claude/launch.json`.
- 서브 에이전트는 다른 서브 에이전트를 부를 수 없어서, 취합하는 메인 역할은 스킬로 둡니다.
- **결과 전달**: 에이전트·스킬 사이의 결과물은 `.claude/workspace/{종류}-{시각}/`에 마크다운으로 저장하고, 받는 쪽은 그 파일을 읽습니다. 규칙은 [.claude/workspace/README.md](.claude/workspace/README.md).
- 가드레일
  - 셸 명령 가드: `.env` 읽기, `pnpm-lock.yaml` 셸 수정, npm·yarn·npx, `git push`, ESLint·Vitest 결과 파일(`--output-file`, `--outputFile`)을 `.claude/workspace/` 밖에 쓰기 차단
  - 파일 쓰기 검사: lockfile 직접 수정·시크릿성 `VITE_` 변수·계정 포함 URL 차단, 억제 주석 추가·ESLint 규칙 끄기는 확인
  - 자동 포맷: 수정한 파일에 Prettier 적용
  - 확인 필요: `pnpm add/remove/update`, `package.json`·설정 파일 수정

## Git

- 브랜치: `<type>/S15P31C102-<번호>/<name>` (type: feature, bugfix, refactor, docs, chore). `develop`에서 분기하고 `develop`으로 MR합니다.
- 커밋 메시지에는 type과 Jira 키를 쓰지 않습니다. `.githooks/prepare-commit-msg`가 `[type] S15P31C102-xx`를 앞에 붙입니다. (최초 1회 `git config --local core.hooksPath .githooks`)
- MR 제목은 `[type] S15P31C102-xx 설명`, 본문은 `.gitlab/merge_request_templates/Default.md`를 따릅니다.
- `main`, `develop`에 직접 push하지 않습니다. push는 사용자가 직접 합니다.
