import { Download } from "lucide-react";
import { Tooltip } from "radix-ui";
import { cn } from "../../lib/cn";

type CollectionExportLinkProps = {
  /** 내려받을 주소. 지금 고른 조건이 담겨 있다. */
  href: string;
  /** 조건에 맞는 기록이 없으면 true. 링크를 막는다. */
  empty: boolean;
};

const EXPORT_CLASS =
  "inline-flex h-(--layout-control-height) items-center gap-2 rounded-control border border-border px-3 text-body tablet:ml-auto";

/**
 * 지금 고른 조건(기간·종·정렬)으로 전체 기록을 내려받는 링크. 페이지와 상관없다.
 * 조건에 맞는 기록이 없으면 비활성으로 두고, 마우스를 올리거나 포커스하면 이유를 툴팁으로 알린다.
 * 비활성 버튼(`disabled`)은 마우스 이벤트를 받지 않아 툴팁이 열리지 않으므로, 포커스할 수 있는 `aria-disabled` 요소로 둔다.
 */
export default function CollectionExportLink({
  href,
  empty,
}: CollectionExportLinkProps) {
  const content = (
    <>
      <Download className="size-4" aria-hidden="true" />
      CSV 내보내기
    </>
  );

  if (!empty) {
    return (
      <a
        href={href}
        download
        className={cn(
          EXPORT_CLASS,
          "text-fg-muted transition-colors duration-150 hover:text-fg",
        )}
      >
        {content}
      </a>
    );
  }

  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <span
            role="link"
            aria-disabled="true"
            tabIndex={0}
            className={cn(EXPORT_CLASS, "cursor-not-allowed text-fg-disabled")}
          >
            {content}
          </span>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="bottom"
            sideOffset={6}
            collisionPadding={16}
            className="z-50 rounded-popover border border-border bg-surface px-3 py-2 text-label text-fg shadow-popover data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-fade-in data-[state=instant-open]:animate-fade-in"
          >
            내보낼 기록이 없습니다.
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
