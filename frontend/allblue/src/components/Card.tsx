import { useId } from "react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

type CardProps = {
  /** 카드 제목(h2). 페이지 제목(h1)은 헤더에 있다. */
  title: string;
  /** 제목 오른쪽에 둘 것(상태 배지, 버튼) */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
};

/** 화면의 카드 공통 틀. 제목으로 이름 붙은 영역(`section`)이라 스크린 리더가 영역 목록에서 찾을 수 있다. */
export default function Card({
  title,
  actions,
  children,
  className,
}: CardProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex min-w-0 flex-col gap-(--layout-card-gap) rounded-card border border-border bg-surface p-(--layout-card-padding)",
        className,
      )}
    >
      <header className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id={titleId} className="text-title font-bold text-fg">
          {title}
        </h2>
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
