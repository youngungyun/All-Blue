import type { RouteObject } from "react-router";
import AppLayout from "./components/layout/AppLayout";
import RouteError from "./components/RouteError";
import AdminPage from "./features/admin/AdminPage";
import DashboardPage from "./features/dashboard/DashboardPage";
import NotFoundPage from "./features/not-found/NotFoundPage";
import StatsPage from "./features/stats/StatsPage";

/**
 * 앱 라우트. 테스트에서도 메모리 라우터로 그대로 쓴다.
 *
 * `handle.title`은 헤더의 페이지 제목(h1)이 된다. 그래서 각 페이지에는 h1을 두지 않는다.
 */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    // 레이아웃 자체가 실패했을 때의 마지막 방어선
    errorElement: <RouteError />,
    children: [
      {
        // 화면에서 난 오류는 여기서 받아 사이드바와 헤더는 그대로 둔다.
        errorElement: <RouteError />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
            handle: { title: "메인" },
          },
          { path: "stats", element: <StatsPage />, handle: { title: "통계" } },
          {
            path: "admin",
            element: <AdminPage />,
            handle: { title: "관리자" },
          },
          {
            path: "*",
            element: <NotFoundPage />,
            handle: { title: "페이지를 찾을 수 없음" },
          },
        ],
      },
    ],
  },
];
