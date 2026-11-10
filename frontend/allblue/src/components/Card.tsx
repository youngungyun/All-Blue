import { useId } from "react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

type CardProps = {
  /** 카드 제목(h2). 페이지 제목(h1)은 헤더에 있다. */
  title: string;
  /** 제목 바로 옆(왼쪽 정렬)에 둘 것(탭, 선택 버튼) */
  titleAside?: ReactNode;
  /** 헤더 오른쪽 끝에 둘 것(상태 배지, 버튼) */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** 받은 이벤트 수(`useStreamEventCount`). 늘어날 때마다 카드 배경이 강조색에서 원래 색으로 돌아온다. 없으면 강조하지 않는다. */
  highlightCount?: number;
};

/** 화면의 카드 공통 틀. 제목으로 이름 붙은 영역(`section`)이라 스크린 리더가 영역 목록에서 찾을 수 있다. */
export default function Card({
  title,
  titleAside,
  actions,
  children,
  className,
  highlightCount,
}: CardProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex min-w-0 flex-col gap-(--layout-card-gap) rounded-card border border-border bg-surface p-(--layout-card-padding)",
        // 강조 배경을 카드 배경 위, 내용 아래에 깔기 위해 쌓임 맥락을 만든다.
        highlightCount !== undefined && "relative isolate",
        className,
      )}
    >
      {highlightCount !== undefined && highlightCount > 0 && (
        <span
          key={highlightCount}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 animate-highlight-fade rounded-card"
        />
      )}
      <header className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id={titleId} className="text-title font-bold text-fg">
          {title}
        </h2>
        {titleAside}
        {actions && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </header>
      {children}
    </section>
  );
}
