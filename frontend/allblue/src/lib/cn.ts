import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * index.css의 커스텀 토큰을 아는 tailwind-merge.
 *
 * 등록하지 않으면 `text-body`(글자 크기)를 글자색으로 보고 `text-fg`를 지우는 식으로 클래스가 사라진다.
 * index.css에 글자 크기·모서리·그림자·애니메이션 토큰을 추가하면 여기에도 이름을 추가한다.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "axis",
        "caption",
        "label",
        "body",
        "body-lg",
        "title",
        "heading",
        "kpi",
        "kpi-lg",
        "nav",
        "nav-sm",
      ],
      radius: ["cell", "control", "card", "popover", "modal"],
      shadow: ["popover", "drawer", "toast"],
      breakpoint: ["tablet", "desktop"],
      ease: ["standard"],
      animate: [
        "toast-in",
        "fade-in",
        "fade-out",
        "drawer-in",
        "drawer-out",
        "heartbeat",
        "heartbeat-ring",
        "roll-out",
        "roll-in",
        "chip-pop",
      ],
    },
  },
});

/**
 * 조건부 클래스를 합치고, 같은 종류의 Tailwind 클래스가 겹치면 뒤의 것만 남긴다.
 *
 * @example
 * cn("px-3 text-fg", isActive && "bg-accent-subtle", className)
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
