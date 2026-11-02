import { Info } from "lucide-react";
import { Tooltip } from "radix-ui";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type InfoTooltipProps = {
  /** 아이콘 버튼의 이름. 스크린 리더가 읽는다. 예: `"로봇 연결 상태 설명"` */
  label: string;
  /** 툴팁 내용 */
  children: ReactNode;
  className?: string;
};

/**
 * i 아이콘을 누르거나 마우스를 올리면 설명을 보여 주는 툴팁. Radix `Tooltip`이라 키보드 포커스로도 열리고 Esc로 닫힌다.
 *
 * Radix Tooltip은 터치로 열리지 않아서, 눌러도 열고 닫히게 열림 상태를 직접 다룬다.
 */
export default function InfoTooltip({
  label,
  children,
  className,
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  // Radix는 pointerdown에서 열린 툴팁을 먼저 닫는다. 누르기 시작할 때의 상태를 기억해 click에서 그 반대로 둔다.
  const openAtPointerDown = useRef(false);

  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            aria-label={label}
            onPointerDown={() => {
              openAtPointerDown.current = open;
            }}
            onClick={(event) => {
              // Radix는 누르면 툴팁을 닫는다. 터치에서도 열리도록 기본 동작을 막고 직접 바꾼다.
              event.preventDefault();
              // 키보드(Enter·Space)로 누르면 pointerdown이 없으므로 지금 상태를 뒤집는다.
              setOpen(event.detail === 0 ? !open : !openAtPointerDown.current);
            }}
            className={cn(
              "grid size-5 shrink-0 place-items-center rounded-full text-fg-muted transition-colors duration-150 hover:text-fg",
              className,
            )}
          >
            <Info className="size-4" aria-hidden="true" />
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="bottom"
            align="start"
            sideOffset={6}
            collisionPadding={16}
            className="z-50 max-w-80 rounded-popover border border-border bg-surface px-3 py-3 text-label text-fg shadow-popover data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-fade-in data-[state=instant-open]:animate-fade-in"
          >
            {children}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
