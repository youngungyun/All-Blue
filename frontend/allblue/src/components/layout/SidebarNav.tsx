import { ChartColumn, House, Shield } from "lucide-react";
import SidebarLink from "./SidebarLink";

/** 메뉴 항목. 경로는 `router.tsx`의 라우트와 같아야 한다. */
const NAV_ITEMS = [
  { to: "/", label: "메인", Icon: House },
  { to: "/stats", label: "통계", Icon: ChartColumn },
  { to: "/admin", label: "관리자", Icon: Shield },
];

type SidebarNavProps = {
  /** 접힌 사이드바면 아이콘만 보여 준다. */
  collapsed: boolean;
  /** 메뉴를 눌렀을 때 호출된다. 서랍에서는 서랍을 닫는 데 쓴다. */
  onNavigate?: () => void;
};

/** 주 메뉴 목록. 사이드바와 메뉴 서랍이 같이 쓴다. */
export default function SidebarNav({ collapsed, onNavigate }: SidebarNavProps) {
  return (
    <nav aria-label="주 메뉴">
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <li key={item.to}>
            <SidebarLink
              {...item}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
