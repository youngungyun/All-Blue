import type { LucideIcon } from "lucide-react";
import { NavLink } from "react-router";
import { cn } from "../../lib/cn";

type SidebarLinkProps = {
  to: string;
  label: string;
  Icon: LucideIcon;
  collapsed: boolean;
  onNavigate?: () => void;
};

/**
 * 사이드바·서랍의 메뉴 항목. `NavLink`가 현재 경로의 링크에 `aria-current="page"`를 붙인다.
 * 접힌 상태에서는 글자를 숨기고 `aria-label`로 이름을 남긴다.
 */
export default function SidebarLink({
  to,
  label,
  Icon,
  collapsed,
  onNavigate,
}: SidebarLinkProps) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      onClick={onNavigate}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        cn(
          "flex h-(--layout-nav-item-height) items-center gap-3 rounded-card px-3 text-body-lg transition-colors duration-150",
          isActive
            ? "bg-accent-subtle font-bold text-accent"
            : "text-fg hover:bg-surface-muted",
        )
      }
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {!collapsed && <span>{label}</span>}
    </NavLink>
  );
}
