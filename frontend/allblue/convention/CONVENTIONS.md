# 프론트엔드 코드 컨벤션

ALL Blue 프론트엔드에서 코드를 쓸 때 따르는 약속입니다(API 호출, 테스트, UI 컴포넌트, 날짜, URL 상태, 애니메이션). 도구가 강제하는 규칙(ESLint, Prettier, 커버리지)과 작업 방식은 [CLAUDE.md](../CLAUDE.md)에 있고, 이 문서는 그 위에서 "어떻게 쓸지"를 정합니다.
규칙을 바꾸면 이 문서를 같이 고칩니다.

## 1. API 호출 파일 구조

### 1-1. 폴더

```
src/
├── api/
│   ├── client.ts            # 공용 클라이언트: apiGet, apiSend, ApiError, ProblemDetails, ErrorCode
│   ├── queryClient.ts       # TanStack Query 기본값 (재시도, staleTime)
│   ├── ping.ts              # 리소스 파일: 타입 + query key + 요청 함수 + 훅
│   └── collections.ts       # (예) 수거 기록
└── mocks/
    ├── handlers.ts          # 명세 예시와 같은 기본 응답
    └── server.ts            # 테스트용 MSW 서버
```

- 서버와 통신하는 코드는 모두 `src/api`에 둡니다. 컴포넌트, 화면(`features`), 훅에서 `fetch`를 직접 부르지 않습니다.
- `src/api`는 다른 폴더(`components`, `features`, `stores`)를 import하지 않습니다. 화면이 `api`를 가져다 씁니다.

### 1-2. 파일 단위: 리소스 하나 = 파일 하나

- 같은 리소스(같은 경로 묶음)의 API를 한 파일에 둡니다. 예: `GET /api/collections`, `GET /api/collections/{id}`, `GET /api/collections/summary` → `collections.ts`
- 같은 파일에 두는 이유: 같은 query key 팩토리를 써야 한 번에 무효화할 수 있기 때문입니다.
- 파일 이름은 경로의 리소스 이름을 camelCase로 씁니다. `/api/robots/state` → `robots.ts`

### 1-3. 파일 안의 순서

한 파일 안에서는 위에서 아래로 이 순서를 지킵니다.

1. 응답·요청 타입
2. query key 팩토리
3. 요청 함수 (`fetchXxx`, `updateXxx` …)
4. 훅 (`useXxx`, `useUpdateXxx` …)

```ts
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./client";

/**
 * `GET /api/ping` 응답.
 *
 * @see docs/communication_spec.md "3-12. 서버 상태 확인"
 */
export type PingResponse = {
  /** 항상 `"ok"` */
  status: "ok";
  /** 응답 시점의 서버 시각 (ISO 8601, KST 오프셋) */
  server_time: string;
};

/** ping 쿼리 key 팩토리 */
export const pingKeys = {
  all: ["ping"] as const,
};

/** 서버 상태를 확인한다. */
export function fetchPing(signal?: AbortSignal): Promise<PingResponse> {
  return apiGet<PingResponse>("/api/ping", signal);
}

/** 서버 상태 쿼리 */
export function usePing() {
  return useQuery({
    queryKey: pingKeys.all,
    queryFn: ({ signal }) => fetchPing(signal),
  });
}
```

### 1-4. 이름

| 대상                        | 이름                  | 예                                     |
| --------------------------- | --------------------- | -------------------------------------- |
| 응답 타입                   | `{이름}Response`      | `CollectionListResponse`               |
| 목록 항목 등 응답 안의 타입 | 명사                  | `Collection`, `HeatmapCell`            |
| 쿼리 파라미터 타입          | `{이름}Params`        | `CollectionListParams`                 |
| 요청 본문 타입              | `{동작}{이름}Request` | `UpdateRobotRequest`                   |
| 문자열 enum                 | 유니온 타입           | `Species = "starfish" \| "sea_urchin"` |
| query key 팩토리            | `{리소스}Keys`        | `collectionKeys`                       |
| 조회 함수                   | `fetch{이름}`         | `fetchCollections`                     |
| 쓰기 함수                   | `{동작}{이름}`        | `updateRobot`, `deleteCollection`      |
| 조회 훅                     | `use{이름}`           | `useCollections`, `useCollection(id)`  |
| 쓰기 훅                     | `use{동작}{이름}`     | `useUpdateRobot`                       |

### 1-5. 타입

- 응답 타입은 `docs/communication_spec.md`의 필드 이름(snake_case)을 그대로 씁니다. 화면에 맞게 바꿔야 하면 `api` 파일 안의 변환 함수 하나에서 하고, 컴포넌트마다 변환하지 않습니다.
- null이 정상인 필드는 `| null`로 드러냅니다. 예: `depth_m`, `q`, `next_cursor`, `segments[].end`, 히트맵 `counts[]` 원소
- 시각은 `string`(ISO 8601, `+09:00`)으로 받습니다. `Date`로 바꾸지 않고, 표시할 때 `src/lib/time.ts`를 거칩니다.
- `"YYYY-MM-DD"`만 있는 날짜는 `new Date()`로 파싱하지 않습니다(UTC 자정이 됨). 문자열 그대로 다룹니다.
- 명세에 없는 필드나 파라미터를 만들지 않습니다. 명세가 없거나 실제 응답과 다르면 추측하지 말고 확인합니다.

### 1-6. 요청 함수

- 요청은 `client.ts`를 거칩니다.
  - 조회: `apiGet<T>(path, signal)`
  - 쓰기: `apiSend<T>(method, path, body)`. 본문 없는 응답(204)이면 `null`
- 조회 함수는 `signal`을 받아서 넘깁니다. 화면을 벗어나면 TanStack Query가 요청을 취소합니다.
- 쿼리 문자열은 `URLSearchParams`로 만듭니다. 값이 없는 선택 파라미터는 넣지 않습니다.
- 시각 파라미터(`from`, `to`)는 ISO 8601 오프셋 문자열로 보냅니다. 에포크 밀리초를 쓰지 않습니다.
- CSV 내보내기처럼 JSON이 아닌 응답은 `apiGet`을 거치지 않고 다운로드 링크나 `blob`으로 처리합니다.

### 1-7. 오류

- 2xx가 아니면 `client.ts`가 `ApiError`를 던집니다. 원본 오류 응답은 `error.problem`(`ProblemDetails`)에 있습니다.
- 백엔드 오류 코드는 `error.problem.code`(`ErrorCode`)입니다. 코드별 처리는 `isApiErrorCode(error, "NOT_FOUND")`로 합니다.
- `ErrorCode`는 백엔드 `common/error/ErrorCode.java`와 같은 값을 유지합니다. 백엔드에 코드가 추가되면 같이 추가합니다.
- 화면에서는 `<ErrorState error={query.error} />`로 보여 줍니다. 오류 문구를 화면마다 따로 만들지 않습니다.
- 재시도는 `queryClient.ts`가 정합니다. 4xx는 재시도하지 않고, 5xx와 네트워크 오류만 2번 재시도합니다. 훅마다 `retry`를 바꾸지 않습니다.

### 1-8. query key

- key는 리소스 파일의 key 팩토리에서만 만듭니다. 문자열 배열을 여기저기서 직접 쓰지 않습니다.
- 넓은 것 → 좁은 것 순서로 만듭니다. `all`을 무효화하면 그 리소스의 쿼리가 모두 다시 받아집니다.

```ts
/** 수거 기록 쿼리 key 팩토리 */
export const collectionKeys = {
  all: ["collections"] as const,
  list: (params: CollectionListParams) =>
    [...collectionKeys.all, "list", params] as const,
  detail: (id: number) => [...collectionKeys.all, "detail", id] as const,
};
```

- 파라미터는 key에 그대로 넣습니다. 파라미터가 바뀌면 key가 바뀌어 새로 받습니다.
- 쓰기가 성공하면 `onSuccess`에서 관련 리소스의 `all`을 무효화합니다.
- "진입 시 한 번 받고 이후 SSE로 갱신"하는 API는 `refetchInterval`로 폴링하지 않습니다.

### 1-9. 화면에서 쓰는 모양

```tsx
const collections = useCollections(params);

if (collections.isPending) {
  return <LoadingState />;
}
if (collections.isError) {
  return (
    <ErrorState
      error={collections.error}
      onRetry={() => void collections.refetch()}
    />
  );
}
if (collections.data.items.length === 0) {
  return <EmptyState message="수거 기록이 없습니다." />;
}
return <CollectionTable items={collections.data.items} />;
```

- 데이터 영역에는 로딩, 오류, 빈 상태를 항상 만듭니다.
- 서버 응답을 `useState`나 zustand에 복사하지 않습니다. TanStack Query 캐시가 유일한 원본입니다.

### 1-10. MSW 핸들러

- `src/mocks/handlers.ts`의 기본 핸들러는 명세 예시와 같은 응답을 돌려줍니다. 새 API를 만들면 기본 핸들러도 같이 추가합니다.
- 목 응답 객체에는 응답 타입을 붙입니다. 타입이 바뀌면 목 데이터도 컴파일 오류로 드러납니다.

```ts
import type { AnyHandler } from "msw";
import { http, HttpResponse } from "msw/http";
import type { PingResponse } from "../api/ping";

const baseUrl = import.meta.env.VITE_API_BASE_URL;

const ping: PingResponse = {
  status: "ok",
  server_time: "2026-10-19T09:35:00.000+09:00",
};

/** 명세 예시와 같은 응답을 돌려주는 기본 핸들러. 테스트별 응답은 `server.use(...)`로 덮어쓴다. */
export const handlers: AnyHandler[] = [
  http.get(`${baseUrl}/api/ping`, () => HttpResponse.json(ping)),
];
```

- 핸들러가 많아지면 `src/mocks/handlers/{리소스}.ts`로 나누고 `handlers.ts`에서 모읍니다.
- MSW 3 API를 씁니다: `msw/http`, 처리되지 않은 요청 옵션은 `onUnhandledFrame`

## 2. 테스트 코드 구조

### 2-1. 위치와 이름

- 테스트는 대상 파일 옆에 `{대상}.test.ts` 또는 `{대상}.test.tsx`로 둡니다.

```
src/
├── api/
│   ├── client.ts
│   └── client.test.ts
├── components/
│   ├── ErrorState.tsx
│   └── ErrorState.test.tsx
├── router.tsx
├── router.test.tsx
└── test/
    ├── setup.ts             # MSW 서버 시작·초기화, cleanup
    └── render.tsx           # renderWithProviders, renderRoutes
```

- 테스트 지원 코드는 `src/test`에 둡니다. `src/test`, `src/mocks`는 커버리지에서 빠지므로 판단 로직을 두지 않습니다.

### 2-2. 무엇을 어떻게 테스트하나

| 대상                                | 방법                                           | 예                      |
| ----------------------------------- | ---------------------------------------------- | ----------------------- |
| 순수 함수 (`lib`, 응답 변환)        | 렌더 없이 입력 → 출력                          | `formatKstDateTime`     |
| 공용 클라이언트·재시도 판단 (`api`) | MSW 응답 → 반환값·오류                         | `apiGet`, `shouldRetry` |
| 데이터를 쓰는 화면·컴포넌트         | MSW 응답 → 화면                                | `StatusPage`            |
| 표시만 하는 컴포넌트                | props → 화면                                   | `ErrorState`            |
| 훅                                  | `renderHook`                                   | `useApplyTheme`         |
| store                               | 액션 → 상태                                    | `themeStore`            |
| 라우팅                              | `router.tsx`의 `routes`를 메모리 라우터로 렌더 | `router.test.tsx`       |

- 네트워크는 MSW로 모킹합니다. `fetch`나 `api` 모듈을 `vi.mock`으로 바꾸지 않습니다. 요청 → 응답 → 화면까지 실제 경로를 지나야 명세와 어긋난 곳을 잡습니다.
- 리소스 파일의 훅(`useCollections` 등)은 따로 테스트하지 않고, 그 훅을 쓰는 화면 테스트에서 함께 확인합니다.
- 라이브러리 자체(TanStack Query, React Router)의 동작은 테스트하지 않습니다. 우리가 정한 설정과 연결만 확인합니다.

### 2-3. 렌더 헬퍼

| 헬퍼                                 | 언제                                          |
| ------------------------------------ | --------------------------------------------- |
| `render(ui)` (Testing Library)       | 라우터·쿼리를 쓰지 않는 컴포넌트              |
| `renderWithProviders(ui, { route })` | `useQuery`, `Link`, `NavLink`를 쓰는 컴포넌트 |
| `renderRoutes(routes, { route })`    | 라우팅 전체, 레이아웃, `errorElement`         |

- 두 헬퍼 모두 테스트마다 새 `QueryClient`(`retry: false`)와 메모리 라우터를 만듭니다. 캐시와 경로가 테스트 사이에 남지 않습니다.

### 2-4. 작성 방식

- `describe`는 대상 이름, `it`은 한국어 평서문으로 동작을 설명합니다(예: `it("204 응답이면 null을 돌려준다")`).
- 본문은 `// given`, `// when`, `// then`으로 나눕니다.
- `describe`, `it`, `expect`, `vi`는 `vitest`에서 직접 import합니다(전역 사용 안 함).
- 요소는 `getByRole`(+ `name`)을 먼저 쓰고, 그다음 `getByLabelText`, `getByText` 순서로 찾습니다. `getByTestId`는 다른 방법이 없을 때만 씁니다.
- 사용자 입력은 `userEvent.setup()`으로 합니다. `fireEvent`는 `userEvent`로 안 되는 이벤트에만 씁니다.
- 비동기 화면은 `findBy*`나 `waitFor`로 기다립니다. 임의의 `setTimeout` 대기를 쓰지 않습니다.
- 시간에 의존하는 로직은 `vi.useFakeTimers()`와 `vi.setSystemTime()`으로 고정하고, 끝나면 `vi.useRealTimers()`로 되돌립니다.
- 기대값은 하드코딩합니다. 기대값을 만들려고 실제 코드(포맷 함수, 상수)를 다시 부르지 않습니다.
- 스냅샷 테스트는 쓰지 않습니다. 확인하려는 동작을 단언으로 씁니다.

```tsx
import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { renderWithProviders } from "../../test/render";
import { StatusPage } from "./StatusPage";

const PING_URL = `${import.meta.env.VITE_API_BASE_URL}/api/ping`;

describe("StatusPage", () => {
  it("서버 시각을 KST로 보여 준다", async () => {
    // given
    server.use(
      http.get(PING_URL, () =>
        HttpResponse.json({
          status: "ok",
          server_time: "2026-10-19T00:00:00.000+09:00",
        }),
      ),
    );

    // when
    renderWithProviders(<StatusPage />);

    // then
    expect(await screen.findByText("2026-10-19 00:00:00 (KST)")).toBeDefined();
  });

  it("서버가 실패하면 ProblemDetail을 보여 준다", async () => {
    // given
    server.use(
      http.get(PING_URL, () =>
        HttpResponse.json(
          { title: "Service Unavailable", status: 503 },
          { status: 503 },
        ),
      ),
    );

    // when
    renderWithProviders(<StatusPage />);

    // then
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("HTTP 503 · Service Unavailable");
  });
});
```

### 2-5. 테스트 데이터

- 각 테스트가 자기 데이터를 만듭니다. 실행 순서에 의존하지 않습니다.
- 기본 응답이 아닌 경우(오류, 빈 목록, null 값)는 테스트 안에서 `server.use(...)`로 덮어씁니다. `setup.ts`가 테스트마다 핸들러를 되돌립니다.
- 처리되지 않은 요청은 오류입니다(`onUnhandledFrame: "error"`). 테스트가 부르는 API는 핸들러가 있어야 합니다.
- zustand store는 테스트마다 초기화합니다: `useXxxStore.setState(useXxxStore.getInitialState())`
- localStorage, `document.documentElement.dataset`처럼 전역에 남는 것은 `afterEach`에서 되돌립니다.

### 2-6. 꼭 다룰 경우

- 데이터 영역은 성공 하나로 끝내지 않고 로딩, 오류(`ProblemDetails` 응답), 빈 상태를 함께 씁니다.
- 이 프로젝트에서 특히 확인할 것
  - `depth_m`, `q`가 `null`이거나 히트맵 칸이 `null`일 때 `NaN`, `undefined`, `null`이 화면에 나오지 않는지
  - KST 자정 경계(`2026-10-19T00:00:00.000+09:00`)가 올바른 날짜로 표시되는지
  - 목록의 다음 페이지(`next_cursor`)와 마지막 페이지(`null`)
  - 연결 상태 `normal`, `delayed`, `disconnected`, `unknown` 각각의 표시

### 2-7. 실행

```bash
pnpm test             # 한 번 실행
pnpm test:watch       # 감시 모드
pnpm test:coverage    # 커버리지 포함. 라인 50% 미만이면 실패
```

- 커버리지에서 `src/main.tsx`, `src/mocks/**`, `src/test/**`, `*.test.*`, `*.d.ts`는 빠집니다.

### 2-8. E2E 테스트 (Playwright)

|             | Vitest + Testing Library            | Playwright                                                                                                          |
| ----------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 환경        | jsdom(가짜 DOM, CSS 없음)           | 실제 Chromium + Vite 개발 서버                                                                                      |
| 확인하는 것 | 함수, 컴포넌트 동작, API 처리, 상태 | CSS가 적용된 실제 화면: 반응형(`desktop:hidden`), 애니메이션 후 상태, 포커스 가두기·복귀, 새로고침 후 유지, 색 대비 |
| 양          | 대부분의 테스트                     | 사용자 흐름 몇 개                                                                                                   |

- jsdom에서 확인할 수 없는 것만 E2E로 씁니다. Vitest로 확인한 동작을 E2E로 다시 테스트하지 않습니다.
- 위치와 이름: 프로젝트 루트 `e2e/{흐름}.spec.ts` (예: `layout.spec.ts`, `theme.spec.ts`, `a11y.spec.ts`). 설정은 `playwright.config.ts`입니다.
- 작성 방식은 Vitest와 같습니다: `test.describe`/`test` 이름은 한국어 평서문, 본문은 `// given`, `// when`, `// then`, 요소는 `getByRole`(+ `name`) 우선.
- 화면 크기는 Figma 프레임으로 정합니다: `test.use({ viewport: { width: 1440, height: 900 } })`, 태블릿 768, 모바일 390.
- 기다리기는 자동 대기 단언(`toBeVisible`, `toHaveCSS`, `toHaveAttribute`)으로 합니다. `page.waitForTimeout`처럼 고정 시간 대기를 쓰지 않습니다.
- E2E는 백엔드 없이 개발 서버만 띄웁니다. API가 필요한 화면은 `page.route("**/api/…", …)`로 응답을 정합니다.
- 브라우저 시간대는 `UTC`로 설정되어 있습니다. 시각 표시가 브라우저 시간대와 상관없이 KST로 나오는지 함께 확인됩니다.
- 접근성은 `@axe-core/playwright`로 화면마다 라이트·다크 WCAG AA 자동 검사를 둡니다. 자동 검사는 일부만 찾으므로 `/a11y-test`를 대신하지 않습니다.

```bash
pnpm exec playwright install chromium   # 처음 한 번, Playwright 버전을 올릴 때
pnpm test:e2e                            # 결과 보고서: playwright-report/index.html
pnpm test:e2e:ui                         # 화면을 보며 한 단계씩 실행
```

- `/full-test`가 `run-e2e` 서브 에이전트로 E2E도 함께 돌립니다. Chromium이 설치되지 않았으면 그 검사는 `실행 불가`로 남습니다(통과로 보지 않음).

### 2-9. CI(Jenkins)와 리포트

MR 빌드의 Frontend 단계에서 단위 테스트와 E2E를 모두 돌리고 결과를 Jenkins 화면에 게시합니다(저장소 루트 `Jenkinsfile`).

| Jenkins 단계   | 실행                                                                             | 게시                                                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Frontend CI`  | `pnpm lint`, `pnpm format:check`, `pnpm test:coverage`, `pnpm build` (`CI=true`) | Vitest 결과 `reports/vitest-junit.xml` → **Test Result**, 커버리지 `coverage/cobertura-coverage.xml` → **Frontend Coverage**, `coverage/**` 아티팩트 |
| `Frontend E2E` | `pnpm test:e2e` (`CI=true`, Playwright Docker 이미지 안)                         | E2E 결과 `reports/e2e-junit.xml` → **Test Result**, `playwright-report/**`·`test-results/**`(실패 스크린샷·trace) 아티팩트                           |

리포트 파일

- CI일 때만 JUnit XML을 남깁니다: `vite.config.ts`의 `reporters`/`outputFile`, `playwright.config.ts`의 `junit` 리포터.
- 둘 다 `reports/`에 씁니다. Playwright는 실행할 때마다 `test-results/`를 비우므로 같은 폴더에 두면 Vitest 결과가 지워집니다.
- 커버리지는 Cobertura XML(`coverage.reporter`의 `"cobertura"`)로 남겨 Jenkins Coverage 플러그인이 읽습니다. 백엔드 JaCoCo와 구분되도록 `id: 'frontend-coverage'`로 게시합니다.
- `reports/`, `coverage/`, `playwright-report/`, `test-results/`는 `.gitignore`, `.prettierignore`, ESLint 무시 목록에 있습니다.

E2E 단계 규칙

- 서버에 브라우저 시스템 라이브러리를 설치(`--with-deps`, root 필요)하지 않고, 공식 이미지 `mcr.microsoft.com/playwright:v<버전>-noble` 안에서 돌립니다(Docker Pipeline 플러그인, `args '--ipc=host'`, `reuseNode true`).
- **이미지 태그는 `package.json`의 `@playwright/test` 버전과 정확히 같아야 합니다.** 그래서 패키지는 범위(`^`) 없이 고정 버전으로 둡니다. 패키지를 올리면 `Jenkinsfile`의 이미지 태그도 같은 커밋에서 올립니다.
- `node_modules`는 앞 단계(`Frontend Install`)의 것을 그대로 씁니다. 컨테이너는 root가 아니라 Jenkins 사용자로 돌기 때문에, `webServer`(`pnpm dev`)가 쓸 pnpm은 corepack으로 컨테이너의 `/tmp`에 설치합니다.
- 지금은 E2E가 실패해도 MR 빌드를 실패시키지 않고 `UNSTABLE`(노란색)로 표시합니다(`catchError`). 몇 번 연속으로 흔들림 없이 통과하면 `catchError`를 빼서 실패가 MR을 막게 바꿉니다.

리포트 보는 곳

- MR 빌드 왼쪽 메뉴: **Test Result**(백엔드·Vitest·E2E 합쳐서), **Frontend Coverage**(파일별 커버된 줄), **Build Artifacts**(`coverage/index.html`, `playwright-report/index.html`).
- Playwright HTML 리포트는 JavaScript로 그려져서 Jenkins 기본 보안 정책(CSP) 아래서는 Jenkins 화면 안에서 열리지 않습니다. 아티팩트를 내려받아 로컬에서 엽니다. 실패한 테스트의 trace는 `pnpm exec playwright show-trace <test-results/…/trace.zip>`으로 봅니다.

## 3. UI 컴포넌트 (Radix UI)

### 3-0. 컴포넌트 파일

- 컴포넌트 파일은 그 컴포넌트를 **`export default`** 합니다. 파일 하나에 컴포넌트 하나, 파일 이름 = 컴포넌트 이름(PascalCase)입니다.

```tsx
// src/components/layout/SidebarNav.tsx
export default function SidebarNav({ collapsed, onNavigate }: SidebarNavProps) {
  // ...
}

// 쓰는 쪽
import SidebarNav from "./SidebarNav";
```

- 같은 파일의 보조 컴포넌트·함수(예: `describeError`)는 export하지 않습니다.
- 컴포넌트가 아닌 파일(`api`, `hooks`, `stores`, `lib`, `router.tsx`)은 named export를 씁니다.

### 3-1. 언제 Radix를 쓰나

- 포커스 이동과 키보드 조작이 필요한 요소는 Radix UI로 만듭니다. 직접 구현하지 않습니다.

| 화면 요소                   | Radix                               |
| --------------------------- | ----------------------------------- |
| 메뉴 서랍, 수거 이미지 모달 | `Dialog`                            |
| 날짜 선택 팝오버, 드롭다운  | `Popover`, `DropdownMenu`, `Select` |
| 통계 기간 탭                | `Tabs`                              |
| 테마 버튼 묶음              | `ToggleGroup`                       |
| 리플레이 슬라이더           | `Slider`                            |
| CSV 다운로드 알림           | `Toast`                             |

- 버튼, 링크, 표처럼 HTML 요소로 충분한 것은 그대로 씁니다.
- import는 통합 패키지에서 합니다: `import { Dialog, ToggleGroup } from "radix-ui";`

### 3-2. 꾸미기

- Radix는 스타일이 없습니다. `index.css` 토큰 클래스로 꾸밉니다.
- 열림·선택 같은 상태는 Radix가 붙이는 속성으로 꾸밉니다: `data-[state=open]:…`, `data-[state=on]:…`, `data-[disabled]:…`
- 클래스 합치기는 `src/lib/cn.ts`의 `cn()`을 씁니다(clsx + tailwind-merge). 감싼 컴포넌트가 바깥 `className`을 받을 때 뒤에 넣어 덮어쓸 수 있게 합니다.

```tsx
<Dialog.Content className={cn("bg-surface p-4", className)}>
```

- `index.css`에 글자 크기·모서리·그림자 토큰을 추가하면 `cn.ts`의 tailwind-merge 설정에도 이름을 추가합니다.

### 3-3. 감싼 컴포넌트 (`src/components/ui/`)

- 여러 화면에서 같은 모양으로 쓰는 Radix 요소는 `src/components/ui/{이름}.tsx`에 감싸 두고, 화면은 그것을 씁니다. 디자인이 바뀌면 한 곳만 고칩니다.
- 한 곳에서만 쓰는 것은 감싸지 않고 바로 써도 됩니다(예: `MenuDrawer`의 `Dialog`).

### 3-4. 접근성

- `Dialog`에는 `Dialog.Title`이 있어야 합니다. 화면에 보이지 않게 하려면 `className="sr-only"`. 설명이 없으면 `Dialog.Content`에 `aria-describedby={undefined}`를 줍니다.
- 아이콘만 있는 항목(`ToggleGroup.Item` 등)에는 `aria-label`을 줍니다.
- 테스트에서는 Radix가 만드는 실제 역할로 찾습니다. `ToggleGroup`(`type="single"`)의 항목은 `radio`(`aria-checked`)입니다.

## 4. 날짜와 시각 (date-fns)

### 4-1. 원칙

- 날짜 포맷과 계산은 `src/lib/time.ts`에서만 합니다. date-fns 4와 `@date-fns/tz`를 씁니다.
- 컴포넌트, 훅, `api` 파일에서 date-fns, `toLocaleString()`, `new Date()` 문자열 조작을 직접 하지 않습니다. 필요한 포맷이 없으면 `time.ts`에 함수를 추가하고 테스트합니다.
- 표시 시간대는 KST(`Asia/Seoul`)로 고정합니다. date-fns 기본 함수는 **브라우저 시간대**로 계산하므로, 항상 `TZDate`로 감싸서 씁니다.

### 4-2. 서버가 KST로 주는데 왜 변환이 필요한가

서버는 시각을 `+09:00`이 붙은 KST 문자열(`2026-10-19T09:35:00.000+09:00`)로 줍니다. 그래도 브라우저 쪽 KST 처리가 필요한 이유는 두 가지입니다.

1. **`Date`에는 시간대가 없습니다.** 서버 문자열을 `new Date()`로 바꾸면 "절대 시각"만 남고, `getHours()`나 date-fns 기본 `format()`은 브라우저 시간대로 다시 계산합니다. 사용자 PC가 KST가 아니면 숫자가 달라집니다.
2. **브라우저가 직접 만드는 시각이 있습니다.** 서버 변환과 상관없이 KST로 바꿔야 합니다.

| 기능                                        | 시각의 출처                | KST 변환                                           |
| ------------------------------------------- | -------------------------- | -------------------------------------------------- |
| 서버가 준 시각 표시(수거 시각, 서버 시각)   | 서버 문자열                | `TZDate`로 감싸 포맷(문자열을 직접 잘라 쓰지 않음) |
| 헤더의 현재 시각 `2026-10-19 (월) 10:32:15` | 브라우저 시계 `Date.now()` | 필요                                               |
| "오늘", "이번 주", 최근 7일의 `from`/`to`   | 브라우저에서 계산          | 필요(KST 0시 기준)                                 |
| 날짜 선택기의 오늘 표시와 고른 날짜         | 브라우저에서 계산          | 필요(react-day-picker `timeZone`)                  |
| "3분 전" 같은 상대 시간                     | 두 절대 시각의 차이        | 필요 없음                                          |

- 서버 시각도 `TZDate`로 다루는 이유: 브라우저가 만든 시각과 같은 함수로 포맷할 수 있고, 요일처럼 계산이 필요한 표시도 같은 방식으로 됩니다. 서버 문자열 형식이 바뀌어도 깨지지 않습니다.
- E2E(`playwright.config.ts`)의 브라우저 시간대가 `UTC`인 이유도 같습니다. 브라우저 시간대가 KST가 아닐 때만 이런 실수가 드러납니다.

```ts
import { TZDate } from "@date-fns/tz";
import { format, isValid } from "date-fns";

export const KST = "Asia/Seoul";

export function formatKstDateTime(iso: string): string {
  const date = new TZDate(iso, KST);
  return isValid(date) ? format(date, "yyyy-MM-dd HH:mm:ss") : "-";
}
```

### 4-3. 규칙

- 서버 시각(ISO 8601, `+09:00`)은 문자열로 받아 `TZDate`로 바꾼 뒤 포맷합니다.
- `"YYYY-MM-DD"`만 있는 날짜(`days[].date`, `rows[].date`)는 파싱하지 않고 문자열 그대로 씁니다.
- "오늘", "이번 주" 같은 경계는 `TZDate`로 KST 기준 `startOfDay`, `startOfWeek`를 구합니다. 서버로 보내는 `from`, `to`는 ISO 8601 오프셋 문자열입니다.
- 요일·상대 시간처럼 언어가 들어가는 포맷은 `date-fns/locale`의 `ko`를 씁니다.
- 해석할 수 없는 값은 `"-"`로 표시합니다. 화면에 `Invalid Date`가 나오지 않게 합니다.
- 날짜 선택은 react-day-picker의 `DayPicker`를 Radix `Popover` 안에 넣고, `timeZone="Asia/Seoul"`과 한국어 locale을 줍니다.

### 4-4. 테스트

- `time.ts`의 함수는 입력 → 출력으로 단위 테스트합니다. KST 자정 경계(`2026-10-18T15:00:00.000Z` → `2026-10-19 00:00:00`)를 꼭 넣습니다.
- 현재 시각에 의존하는 함수(상대 시간)는 `vi.useFakeTimers()`와 `vi.setSystemTime()`으로 고정합니다.

## 5. URL 상태 (nuqs)

- 목록 필터·정렬·기간처럼 링크로 공유하거나 새로고침 후에도 남아야 하는 값은 nuqs의 `useQueryState`로 URL 검색 파라미터에 둡니다.
- 파서와 기본값은 화면별 훅(예: `useCollectionFilters`) 한 곳에 모읍니다: `parseAsStringLiteral(["time", "count"]).withDefault("time")`
- 서버가 주는 커서(`next_cursor`)는 URL에 넣지 않습니다. TanStack Query의 `useInfiniteQuery`가 들고 있습니다.
- nuqs 어댑터(`nuqs/adapters/react-router/v8`)는 `App.tsx`와 `src/test/render.tsx`에서 감쌉니다.

## 6. 애니메이션

### 6-1. 방법

라이브러리(framer-motion 등)를 쓰지 않고 CSS와 브라우저 기능으로 합니다.

| 대상                        | 방법                                | 클래스·코드                                                                  |
| --------------------------- | ----------------------------------- | ---------------------------------------------------------------------------- |
| hover, 선택 색 변화         | CSS transition                      | `transition-colors duration-150`                                             |
| 사이드바 접기·펼치기        | 폭 transition                       | `transition-[width] duration-200 ease-standard` + `overflow-hidden`          |
| 메뉴 서랍, 대화상자, 팝오버 | Radix 상태 속성 + `@keyframes` 토큰 | `data-[state=open]:animate-drawer-in data-[state=closed]:animate-drawer-out` |
| 테마 전환                   | View Transitions API 크로스페이드   | `useApplyTheme`의 `document.startViewTransition`                             |

- 키프레임과 곡선은 `index.css`의 `@theme` 토큰(`--ease-standard`, `--animate-*`)으로 정의하고, 화면에서 시간·곡선을 임의 값으로 쓰지 않습니다.
- Radix는 `data-state="closed"`가 된 뒤 애니메이션이 끝날 때까지 요소를 남겨 두므로, 닫힘 애니메이션도 CSS만으로 됩니다.
- View Transitions API를 지원하지 않는 브라우저와 jsdom에서는 효과 없이 바로 바뀝니다.

### 6-2. 지킬 것

- 길이는 200ms 이하. 관제 화면이라 값이 늦게 보이면 안 됩니다.
- 0.5초마다 바뀌는 로봇 상태 값(수심, 자세, RC 명령)에는 전환 효과를 넣지 않습니다.
- `prefers-reduced-motion: reduce`이면 움직임을 없앱니다. CSS는 `index.css`가 전역으로 줄이고, JS로 시작하는 효과는 `matchMedia("(prefers-reduced-motion: reduce)")`를 확인해 건너뜁니다.
- 새로고침 직후 첫 테마 적용에는 효과를 넣지 않습니다(`index.html` 스크립트가 이미 적용함).
