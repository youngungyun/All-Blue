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

/**
 * 헤더의 테마 선택. Radix `ToggleGroup`(`type="single"`)이라 스크린 리더에는 라디오 그룹으로 읽히고,
 * Tab으로 한 번 들어온 뒤 방향키로 고른다.
 */
export default function ThemeToggle() {
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);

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
      className="flex h-(--layout-control-height) items-center gap-1 rounded-control border border-border px-1"
    >
      {OPTIONS.map(({ value, label, Icon }) => (
        <ToggleGroup.Item
          key={value}
          value={value}
          aria-label={label}
          className={cn(
            "grid size-6 place-items-center rounded-control text-fg-muted transition-colors duration-150 hover:text-fg",
            "data-[state=on]:bg-inverse data-[state=on]:text-inverse-fg",
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
