import { useState } from "react";
import { Outlet } from "react-router";
import { useApplyTheme } from "../../hooks/useApplyTheme";
import AppHeader from "./AppHeader";
import MenuDrawer from "./MenuDrawer";
import Sidebar from "./Sidebar";

/**
 * 모든 화면의 공통 틀. 사이드바(데스크톱), 메뉴 서랍(그보다 좁은 화면), 헤더, `<main>`으로 이뤄진다.
 * 테마 적용(`useApplyTheme`)도 여기서 한 번만 한다.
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
        <AppHeader onOpenMenu={() => setDrawerOpen(true)} />
        <main className="flex flex-col gap-(--layout-gap)">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
