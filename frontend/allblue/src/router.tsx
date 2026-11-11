import { lazy } from "react";
import type { RouteObject } from "react-router";
import AppLayout from "./components/layout/AppLayout";
import RouteError from "./components/RouteError";
import DashboardPage from "./features/dashboard/DashboardPage";
import NotFoundPage from "./features/not-found/NotFoundPage";

/**
 * 앱 라우트. 테스트에서도 메모리 라우터로 그대로 쓴다.
 *
 * `handle.title`은 헤더의 페이지 제목(h1)이 된다. 그래서 각 페이지에는 h1을 두지 않는다.
 *
 * 통계(차트 라이브러리, 날짜 선택기)와 관리자(일부 사용자만 씀) 화면은 메인 청크에서 떼어 들어갈 때 불러온다.
 * 로딩 표시는 `AppLayout`의 `Suspense`가 맡는다.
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
          {
            path: "stats",
            Component: lazy(() => import("./features/stats/StatsPage")),
            handle: { title: "통계" },
          },
          {
            path: "admin",
            Component: lazy(() => import("./features/admin/AdminPage")),
            handle: { title: "관리자" },
          },
          {
            path: "admin/mock",
            Component: lazy(
              () => import("./features/mock-admin/MockAdminPage"),
            ),
            handle: { title: "목 데이터" },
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
