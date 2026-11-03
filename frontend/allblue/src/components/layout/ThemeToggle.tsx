import { Monitor, Moon, Sun } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { cn } from "../../lib/cn";
import { useThemeStore } from "../../stores/themeStore";
import type { ThemePreference } from "../../stores/themeStore";

/** 테마 버튼. Figma 헤더 순서(해 · 달 · 모니터)를 따른다. */
const OPTIONS: { value: ThemePreference; label: string; Icon: LucideIcon }[] = [
  { value: "light", label: "라이트 모드", Icon: Sun },
  { value: "dark", label: "다크 모드", Icon: Moon },
  { value: "system", label: "시스템 설정", Icon: Monitor },
];

/** 버튼 하나의 폭(size-7, 28px)과 버튼 사이 간격(gap-1, 4px)을 더한 값. 선택 배경이 이만큼씩 움직인다. */
const ITEM_STEP_PX = 32;

/**
 * 헤더의 테마 선택. Radix `ToggleGroup`(`type="single"`)이라 스크린 리더에는 라디오 그룹으로 읽히고,
 * Tab으로 한 번 들어온 뒤 방향키로 고른다.
 * 선택 배경은 버튼 뒤의 막대 하나라서, 선택을 바꾸면 새 버튼 쪽으로 200ms 동안 미끄러진다
 * (View Transition 지원 브라우저는 `index.css`의 `theme-indicator`, 그 밖은 CSS transition).
 */
export default function ThemeToggle() {
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);
  const selectedIndex = OPTIONS.findIndex(
    (option) => option.value === preference,
  );

  return (
    <ToggleGroup.Root
      type="single"
      value={preference}
      onValueChange={(value) => {
        // 이미 선택된 버튼을 다시 누르면 ""가 온다. 항상 하나는 선택된 상태로 둔다.
        const next = OPTIONS.find((option) => option.value === value);
        if (next) {
          setPreference(next.value);
        }
      }}
      aria-label="화면 테마"
      className="relative flex h-(--layout-control-height) items-center gap-1 rounded-control border border-border px-1"
    >
      {/*
        테마 전환은 화면 전체를 View Transition으로 크로스페이드해서, 일반 transition은 가려진다.
        그래서 이 막대에 이름을 붙여 따로 이동시키고, View Transition이 있는 브라우저에서는 transition을 끈다.
      */}
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-1 my-auto size-7 rounded-control bg-inverse transition-transform duration-200 ease-standard [view-transition-name:theme-indicator] supports-[view-transition-name:none]:transition-none"
        style={{ transform: `translateX(${selectedIndex * ITEM_STEP_PX}px)` }}
      />
      {OPTIONS.map(({ value, label, Icon }) => (
        <ToggleGroup.Item
          key={value}
          value={value}
          aria-label={label}
          className={cn(
            "relative grid size-7 place-items-center rounded-control text-fg-muted transition-colors duration-200 hover:text-fg",
            "data-[state=on]:text-inverse-fg data-[state=on]:hover:text-inverse-fg",
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
