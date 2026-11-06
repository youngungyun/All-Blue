import { Suspense, useState } from "react";
import { Outlet } from "react-router";
import { useApplyTheme } from "../../hooks/useApplyTheme";
import LoadingState from "../LoadingState";
import AppHeader from "./AppHeader";
import AppToaster from "./AppToaster";
import MenuDrawer from "./MenuDrawer";
import ServerAlertBanner from "./ServerAlertBanner";
import Sidebar from "./Sidebar";

/**
 * 모든 화면의 공통 틀. 사이드바(데스크톱), 메뉴 서랍(그보다 좁은 화면), 서버 경고 배너, 헤더, `<main>`, 알림 토스트로 이뤄진다.
 * 테마 적용(`useApplyTheme`)도 여기서 한 번만 한다.
 * 화면 코드를 불러오는 동안에도 틀은 그대로 두고 `<main>` 자리에만 로딩을 보여 준다.
 */
export default function AppLayout() {
  useApplyTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-svh desktop:flex">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
      />
      <MenuDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col gap-(--layout-gap) p-(--layout-page-padding)">
        <ServerAlertBanner />
        <AppHeader onOpenMenu={() => setDrawerOpen(true)} />
        <main className="flex flex-col gap-(--layout-gap)">
          <Suspense fallback={<LoadingState label="화면을 불러오는 중…" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <AppToaster />
    </div>
  );
}
