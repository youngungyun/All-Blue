import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { NuqsAdapter } from "nuqs/adapters/react-router/v8";
import type { ReactElement } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { RouteObject } from "react-router";

type RenderOptions = {
  route?: string;
};

/** 테스트마다 새 QueryClient를 만들어 캐시가 테스트 사이에 남지 않게 한다. 재시도는 끈다. */
function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

/**
 * 라우트 배열을 메모리 라우터로 렌더한다. 앱과 같이 nuqs 어댑터로 감싸므로
 * `useQueryState`를 쓰는 화면은 `route`의 검색 파라미터(`"/collections?sort=count"`)로 시작 상태를 준다.
 *
 * @param routes 렌더할 라우트. 앱 라우팅 전체를 확인할 때는 `router.tsx`의 `routes`를 넘긴다.
 * @param options.route 처음 열 경로. 기본값 `"/"`
 */
export function renderRoutes(
  routes: RouteObject[],
  { route = "/" }: RenderOptions = {},
) {
  // nuqs 어댑터는 처음 값을 라우터가 아니라 `window.location.search`에서 읽는다. 둘을 같은 URL로 맞춘다.
  window.history.replaceState(null, "", route);
  const router = createMemoryRouter(routes, { initialEntries: [route] });
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <NuqsAdapter>
        <RouterProvider router={router} />
      </NuqsAdapter>
    </QueryClientProvider>,
  );
}

/**
 * 컴포넌트 하나를 QueryClient, nuqs 어댑터, 라우터 안에서 렌더한다.
 * `Link`, `NavLink`, `useQueryState`를 쓰는 컴포넌트도 그대로 렌더된다.
 */
export function renderWithProviders(
  ui: ReactElement,
  options: RenderOptions = {},
) {
  return renderRoutes([{ path: "*", element: ui }], options);
}
