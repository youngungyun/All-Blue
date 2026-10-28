---
name: test
description: 테스트 코드(*.test.ts, *.test.tsx), 테스트 지원 코드(src/test), Playwright E2E 테스트(e2e/*.spec.ts)를 작성하거나 수정할 때 따르는 규칙
paths:
  - "src/**/*.test.ts"
  - "src/**/*.test.tsx"
  - "src/test/**"
  - "e2e/**"
  - "playwright.config.ts"
---

# 테스트 규칙

## 종류와 위치

- 테스트는 대상 파일 옆에 `{대상}.test.ts(x)`로 둡니다.
- 순수 함수(시간 포맷, 응답 변환, 쿼터니언 계산)는 렌더 없이 단위 테스트합니다.
- 컴포넌트·훅은 Testing Library로, 네트워크는 MSW로 모킹합니다. `fetch`나 API 모듈을 `vi.mock`으로 바꾸지 않습니다. 요청 → 응답 → 화면까지 실제 경로를 지나야 명세 불일치를 잡습니다.
- 공통 설정은 `src/test/setup.ts`에 있습니다(MSW 서버 시작, `cleanup`, 핸들러 초기화). 처리되지 않은 요청은 오류(`onUnhandledFrame: 'error'`)이므로, 테스트가 부르는 API는 핸들러가 있어야 합니다.
- TanStack Query를 쓰는 컴포넌트는 테스트마다 새 `QueryClient`(`retry: false`)로 감쌉니다. 캐시가 테스트 사이에 남지 않게 합니다.
- 각 테스트가 자기 데이터를 만들고, 실행 순서에 의존하지 않습니다. zustand store는 테스트마다 초기화합니다.
- `src/test/render.tsx`의 헬퍼가 QueryClient, nuqs 어댑터, 메모리 라우터를 함께 감쌉니다. nuqs(`useQueryState`)를 쓰는 컴포넌트는 `renderWithProviders(ui, { route: "/collections?sort=count" })`처럼 시작 URL로 상태를 줍니다.
- Radix 컴포넌트는 실제 역할로 찾습니다. 예: `ToggleGroup`(`type="single"`)의 항목은 `radio`(`aria-checked`), `Dialog`는 `dialog`(이름은 `Dialog.Title`). `Dialog`는 Portal로 `body`에 렌더되지만 `screen` 쿼리로 찾을 수 있습니다.
- jsdom에 없는 API(`ResizeObserver`, `hasPointerCapture` 등)를 쓰는 Radix 컴포넌트(`Select`, `Slider`)를 처음 테스트할 때는 `src/test/setup.ts`에 최소한의 polyfill을 둡니다. jsdom에는 CSS 애니메이션과 `document.startViewTransition`이 없어 효과 없이 바로 바뀝니다.

## 작성 방식

- `describe`는 대상 이름, `it`은 한국어 평서문으로 동작을 설명합니다(예: `it("204 응답이면 null을 돌려준다")`). 본문은 `// given`, `// when`, `// then` 주석으로 나눕니다.
- `vitest`에서 `describe`, `it`, `expect`, `vi`를 직접 import합니다(전역 사용 안 함).
- 요소는 `getByRole`(+ `name`)을 우선 찾고, 그다음 `getByLabelText`, `getByText`. `getByTestId`는 다른 방법이 없을 때만 씁니다.
- 사용자 입력은 `userEvent.setup()`으로 합니다. `fireEvent`는 `userEvent`로 안 되는 이벤트에만 씁니다.
- 비동기 화면은 `findBy*`나 `waitFor`로 기다립니다. 임의의 `setTimeout` 대기를 쓰지 않습니다.
- 시간에 의존하는 로직(ping 끊김 판정, 상대 시간 표시)은 `vi.useFakeTimers()`와 `vi.setSystemTime()`으로 고정합니다. 테스트 끝에 `vi.useRealTimers()`.
- 스냅샷 테스트는 쓰지 않습니다. 확인하려는 동작을 단언으로 씁니다.

## E2E (Playwright, `e2e/*.spec.ts`)

- jsdom에서 확인할 수 없는 것만 씁니다: 반응형(`desktop:hidden`), 실제 폭·색(`toHaveCSS`), 애니메이션이 끝난 뒤 상태, 포커스 가두기·복귀, 새로고침 후 유지, axe 접근성 검사. Vitest로 확인한 동작을 다시 테스트하지 않습니다.
- 이름과 구조는 Vitest와 같습니다: 한국어 평서문 `test()` 이름, `// given`, `// when`, `// then`, `getByRole`(+ `name`) 우선.
- 화면 크기는 `test.use({ viewport })`로 Figma 프레임(1440 · 768 · 390)에 맞춥니다.
- 고정 시간 대기(`page.waitForTimeout`)를 쓰지 않고 자동 대기 단언(`toBeVisible`, `toHaveCSS`, `toHaveAttribute`)으로 기다립니다.
- 백엔드는 띄우지 않습니다. API가 필요하면 `page.route("**/api/…", …)`로 응답을 정합니다.
- 브라우저 시간대는 `playwright.config.ts`에서 `UTC`입니다. 바꾸지 않습니다(KST 고정 확인용).
- 다운로드, 외부 사이트 이동, 되돌릴 수 없는 동작은 E2E에서 실제로 하지 않고 `page.route`로 막습니다.

## 꼭 다룰 경우

- 성공 경로 하나로 끝내지 않고 로딩, 오류(`ProblemDetails` 응답), 빈 목록을 함께 씁니다.
- 이 프로젝트에서 특히 확인할 것:
  - `depth_m`, `q`가 `null`인 상태, 히트맵 `null` 칸이 화면에 `NaN`/`undefined` 없이 표시되는지
  - KST 자정 경계의 시각(`2026-10-19T00:00:00.000+09:00`)이 올바른 날짜로 표시되는지
  - SSE 이벤트 수신 시 화면 갱신, 형식이 틀린 이벤트 무시, 연결 끊김 표시
  - 수거 목록 다음 페이지(`next_cursor`)와 마지막 페이지(`null`)
  - 연결 상태 `normal`/`delayed`/`disconnected`/`unknown` 각각의 표시

## 하지 않을 것

- 테스트를 통과시키려고 단언을 약하게 바꾸거나, `it.skip`/`it.todo`로 돌리거나, 테스트를 지우지 않습니다. 그래야 한다면 이유와 함께 사용자에게 먼저 확인합니다.
- 운영 코드에 테스트 전용 분기(`if (import.meta.env.MODE === 'test')`)를 넣지 않습니다.
