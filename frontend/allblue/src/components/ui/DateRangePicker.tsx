import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { Popover } from "radix-ui";
import { DayPicker } from "react-day-picker";
import type { DateRange } from "react-day-picker";
import { ko } from "react-day-picker/locale";
import { cn } from "../../lib/cn";
import { formatKstDate, KST } from "../../lib/time";

type DateRangePickerProps = {
  /** 버튼 이름. 스크린 리더가 고른 기간과 함께 읽는다. */
  label: string;
  value: DateRange | undefined;
  onChange: (range: DateRange | undefined) => void;
  /** 고를 수 있는 마지막 날. 이후 날짜는 고를 수 없고, 다음 달로도 넘어가지 않는다. */
  maxDate?: Date;
};

/** 기간 글자. 끝 날짜가 없으면 시작 날짜만 보여 준다. */
function rangeText(range: DateRange | undefined): string {
  if (!range?.from) {
    return "기간 선택";
  }
  const from = formatKstDate(range.from);
  return range.to ? `${from} ~ ${formatKstDate(range.to)}` : `${from} ~`;
}

/**
 * 시작일과 종료일을 달력 하나에서 고르는 팝오버. 달력은 KST 기준으로 그린다.
 * react-day-picker 기본 CSS는 쓰지 않고 `classNames`로 토큰 색을 입힌다.
 * 버튼은 기간 전체(`yyyy-MM-dd ~ yyyy-MM-dd`)가 들어가는 폭으로 고정해, 날짜를 골라도 옆 필터가 밀리지 않게 한다.
 * 달력 아래의 "초기화"는 고른 기간만 지운다(`onChange(undefined)`). 기간을 고르지 않았으면 누를 수 없다.
 */
export default function DateRangePicker({
  label,
  value,
  onChange,
  maxDate,
}: DateRangePickerProps) {
  const text = rangeText(value);

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`${label} ${text}`}
        className="inline-flex h-(--layout-control-height) w-60 max-w-full cursor-pointer items-center gap-2 rounded-control border border-border-strong bg-surface px-3 text-body tabular-nums transition-colors duration-150 hover:bg-surface-muted"
      >
        <Calendar
          className="size-4 shrink-0 text-fg-muted"
          aria-hidden="true"
        />
        <span
          className={cn("truncate", value?.from ? "text-fg" : "text-fg-muted")}
        >
          {text}
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={4}
          align="start"
          className="z-50 rounded-popover border border-border bg-surface p-3 shadow-popover data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
        >
          <DayPicker
            mode="range"
            selected={value}
            onSelect={onChange}
            timeZone={KST}
            locale={ko}
            disabled={maxDate ? { after: maxDate } : undefined}
            endMonth={maxDate}
            showOutsideDays
            components={{
              Chevron: ({ orientation }) =>
                orientation === "left" ? (
                  <ChevronLeft className="size-4" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-4" aria-hidden="true" />
                ),
            }}
            classNames={{
              root: "relative text-body text-fg",
              months: "flex flex-col gap-4",
              month: "flex flex-col gap-2",
              month_caption: "flex h-8 items-center px-1",
              caption_label: "text-body font-bold",
              nav: "absolute top-3 right-3 flex items-center gap-1",
              button_previous:
                "grid size-8 cursor-pointer place-items-center rounded-control text-fg-muted transition-colors duration-150 hover:bg-surface-muted hover:text-fg aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent",
              button_next:
                "grid size-8 cursor-pointer place-items-center rounded-control text-fg-muted transition-colors duration-150 hover:bg-surface-muted hover:text-fg aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent",
              month_grid: "border-collapse",
              weekdays: "flex",
              weekday: "w-9 pb-1 text-caption font-normal text-fg-muted",
              week: "mt-0.5 flex",
              day: "group size-9 p-0 text-center",
              day_button:
                "size-9 cursor-pointer rounded-control tabular-nums transition-colors duration-150 hover:bg-surface-muted group-aria-selected:hover:bg-transparent",
              today: "font-bold text-accent",
              outside: "text-fg-disabled",
              disabled:
                "text-fg-disabled [&>button]:cursor-not-allowed [&>button]:hover:bg-transparent",
              selected: "bg-accent-subtle",
              range_start:
                "rounded-l-control [&>button]:bg-inverse [&>button]:text-inverse-fg",
              range_end:
                "rounded-r-control [&>button]:bg-inverse [&>button]:text-inverse-fg",
              range_middle: "[&>button]:rounded-none",
              hidden: "invisible",
            }}
          />
          {/* 고른 기간만 지운다. 팝오버는 열어 둬서 바로 다시 고를 수 있다. 보이는 글자 "초기화"가 이름에 들어 있다. */}
          <div className="mt-2 flex justify-end border-t border-border pt-2">
            <button
              type="button"
              aria-label={`${label} 초기화`}
              onClick={() => onChange(undefined)}
              disabled={!value?.from}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control px-3 text-label text-fg-muted transition-colors duration-150 hover:bg-surface-muted hover:text-fg disabled:cursor-not-allowed disabled:text-fg-disabled disabled:hover:bg-transparent"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              초기화
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
