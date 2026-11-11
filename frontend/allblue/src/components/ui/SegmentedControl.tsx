import { ToggleGroup } from "radix-ui";
import { cn } from "../../lib/cn";

type SegmentedControlProps<T extends string> = {
  /** 묶음 이름. 스크린 리더가 읽는다. 예: `"기간"` */
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** true면 고를 수 없게 잠근다. 고른 값은 그대로 보여 준다. */
  disabled?: boolean;
  className?: string;
};

/**
 * 하나만 고르는 버튼 묶음(기간, 종 같은 필터). Radix `ToggleGroup`이라 라디오 그룹으로 읽히고 방향키로 고른다.
 * 이미 고른 버튼을 다시 눌러도 선택이 풀리지 않는다.
 */
export default function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        const option = options.find((item) => item.value === next);
        if (option) {
          onChange(option.value);
        }
      }}
      aria-label={label}
      className={cn(
        "inline-flex h-(--layout-control-height) items-center gap-1 rounded-control border border-border p-1",
        className,
      )}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className="h-full rounded-control px-3 text-label whitespace-nowrap text-fg-muted transition-colors duration-150 hover:text-fg disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:text-fg-muted data-[state=on]:bg-inverse data-[state=on]:font-bold data-[state=on]:text-inverse-fg"
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
