import { Menu } from "lucide-react";
import { useMatches } from "react-router";
import ConnectionStatus from "./ConnectionStatus";
import HeaderClock from "./HeaderClock";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";

type AppHeaderProps = {
  /** 메뉴 서랍을 연다. 데스크톱보다 좁은 화면에서만 버튼이 보인다. */
  onOpenMenu: () => void;
};

/**
 * 페이지 헤더. 메뉴 버튼, 페이지 제목(h1), 로봇·서버 연결 상태, 테마 토글, KST 현재 시각을 보여 준다.
 * 모바일은 제목과 알림 · 연결 상태 · 테마와 시각의 세 줄로, 태블릿부터는 한 줄로 둔다.
 * 모바일 연결 상태 줄은 두 칸이 폭을 다 써야 글자가 세로로 쌓이지 않아서, 알림 버튼을 제목 줄로 올렸다.
 */
export default function AppHeader({ onOpenMenu }: AppHeaderProps) {
  const title = useRouteTitle();

  return (
    <header className="flex min-h-14 flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="메뉴 열기"
        className="grid size-9 place-items-center rounded-control text-fg-muted hover:bg-surface-muted desktop:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>
      <h1 className="text-heading font-bold text-fg">{title}</h1>
      {/* 모바일은 제목 줄 오른쪽 끝, 태블릿부터는 연결 상태 바로 앞에 온다. */}
      <div className="ml-auto">
        <NotificationBell />
      </div>
      <div className="flex w-full flex-col gap-3 tablet:w-auto tablet:flex-row tablet:items-center tablet:gap-4">
        <div className="flex items-center">
          <ConnectionStatus />
        </div>
        <div className="flex items-center justify-between gap-4">
          <ThemeToggle />
          <HeaderClock />
        </div>
      </div>
    </header>
  );
}

/**
 * 현재 페이지 제목. 가장 안쪽 라우트의 `handle.title`이며, `router.tsx`에서 라우트마다 정한다.
 *
 * @returns 제목이 없으면 `"All Blue"`
 */
function useRouteTitle(): string {
  const matches = useMatches();
  const titles = matches.map((match) => match.handle).filter(hasTitle);
  return titles.at(-1)?.title ?? "All Blue";
}

/** 라우트 `handle`에 문자열 `title`이 있는지 확인한다. */
function hasTitle(handle: unknown): handle is { title: string } {
  return (
    typeof handle === "object" &&
    handle !== null &&
    "title" in handle &&
    typeof handle.title === "string"
  );
}
