import { ChevronsLeft, ChevronsRight } from "lucide-react";
import icon from "../../assets/icon.webp";
import logo from "../../assets/logo.webp";
import { cn } from "../../lib/cn";
import SidebarNav from "./SidebarNav";

type SidebarProps = {
  collapsed: boolean;
  onToggle: () => void;
};

/**
 * 데스크톱 전용 사이드바. 그보다 좁은 화면은 `MenuDrawer`가 같은 메뉴를 보여 준다.
 * 접고 펼칠 때 폭이 200ms 동안 바뀐다.
 */
export default function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const ToggleIcon = collapsed ? ChevronsRight : ChevronsLeft;
  const toggleLabel = collapsed ? "메뉴 펼치기" : "메뉴 접기";

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-svh shrink-0 flex-col gap-4 overflow-hidden border-r border-border bg-surface p-4 whitespace-nowrap transition-[width] duration-200 ease-standard desktop:flex",
        collapsed ? "w-(--layout-sidebar-collapsed)" : "w-(--layout-sidebar)",
      )}
    >
      {/* 펼치면 글자 로고, 접으면 정사각형 아이콘(40px)을 보여 준다. 높이가 같아 아래 메뉴가 움직이지 않는다. */}
      <div className="flex h-10 shrink-0 items-center justify-center">
        {collapsed ? (
          <img
            src={icon}
            alt="All Blue"
            className="size-10 shrink-0 object-contain"
          />
        ) : (
          <img src={logo} alt="All Blue" className="h-10 w-auto max-w-none" />
        )}
      </div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!collapsed}
        aria-label={toggleLabel}
        className={cn(
          "flex h-(--layout-nav-item-height) items-center gap-3 rounded-card text-nav-sm text-fg-muted transition-colors duration-150 hover:bg-surface-muted",
          collapsed ? "justify-center" : "px-3",
        )}
      >
        <ToggleIcon className="size-5 shrink-0" aria-hidden="true" />
        {!collapsed && <span>{toggleLabel}</span>}
      </button>
      <SidebarNav collapsed={collapsed} />
    </aside>
  );
}
