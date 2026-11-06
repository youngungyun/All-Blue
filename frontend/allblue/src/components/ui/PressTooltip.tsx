import { Tooltip } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactElement, ReactNode } from "react";
import { cn } from "../../lib/cn";

type PressTooltipProps = {
  /** 툴팁 내용 */
  content: ReactNode;
  /** 툴팁을 여는 요소 하나. Radix가 이 요소에 이벤트를 붙인다. */
  children: ReactElement;
  /** 트리거 기준 위치. 기본값 `"bottom"` */
  side?: "top" | "bottom";
  /** 내용 상자의 모양 */
  contentClassName?: string;
};

/** 이만큼 누르고 있어야 연다. 짧게 건드리거나 스크롤을 시작할 때 깜빡이지 않게 한다. */
const PRESS_DELAY_MS = 300;

/**
 * 마우스를 올린 동안, 터치로 꾹 누르는 동안 보이는 툴팁. 키보드 포커스로도 열리고 Esc로 닫힌다.
 * Radix Tooltip은 터치에 반응하지 않아서, 터치만 직접 처리한다. 손을 떼거나 스크롤이 시작되면(`pointercancel`) 닫는다.
 *
 * 부모에 `Tooltip.Provider`가 있어야 한다. 표처럼 한곳에 여러 개를 둘 때 Provider를 하나만 쓰기 위해서다.
 */
export default function PressTooltip({
  content,
  children,
  side = "bottom",
  contentClassName,
}: PressTooltipProps) {
  const [open, setOpen] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const touching = useRef(false);

  useEffect(() => () => clearTimeout(pressTimer.current), []);

  const endPress = (event: PointerEvent) => {
    if (event.pointerType !== "touch") {
      return;
    }
    touching.current = false;
    clearTimeout(pressTimer.current);
    setOpen(false);
  };

  return (
    <Tooltip.Root open={open} onOpenChange={setOpen}>
      <Tooltip.Trigger
        asChild
        // 꾹 누를 때 글자 선택과 iOS의 길게 누르기 메뉴가 뜨지 않게 한다.
        className="select-none [-webkit-touch-callout:none]"
        onPointerDown={(event) => {
          if (event.pointerType === "touch") {
            touching.current = true;
            clearTimeout(pressTimer.current);
            pressTimer.current = setTimeout(
              () => setOpen(true),
              PRESS_DELAY_MS,
            );
          }
        }}
        onPointerUp={endPress}
        onPointerCancel={endPress}
        onContextMenu={(event) => {
          // Android는 길게 누르면 contextmenu를 보낸다. 그대로 두면 터치가 취소되어 툴팁이 닫힌다.
          if (touching.current) {
            event.preventDefault();
          }
        }}
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={6}
          collisionPadding={16}
          className={cn(
            "z-50 max-w-80 rounded-popover border border-border bg-surface px-3 py-2 text-label text-fg shadow-popover data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-fade-in data-[state=instant-open]:animate-fade-in",
            contentClassName,
          )}
        >
          {content}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
