import { Calendar } from "lucide-react";
import { Popover } from "radix-ui";
import { DayPicker } from "react-day-picker";
import { ko } from "react-day-picker/locale";
import { formatKstDate, KST } from "../../lib/time";

type DatePickerProps = {
  /** 연결할 label의 id. 버튼이 이 label로 이름을 얻는다. */
  labelId: string;
  value: Date | undefined;
  onChange: (date: Date | undefined) => void;
};

/** 날짜 하나를 고르는 팝오버. 달력은 KST 기준으로 그린다. */
export default function DatePicker({
  labelId,
  value,
  onChange,
}: DatePickerProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-labelledby={labelId}
        className="inline-flex h-(--layout-control-height) items-center gap-2 rounded-control border border-border-strong bg-surface px-3 text-body"
      >
        <Calendar className="size-4 text-fg-muted" aria-hidden="true" />
        {value ? formatKstDate(value) : "날짜 선택"}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={4}
          className="z-50 rounded-popover border border-border bg-surface p-3 shadow-popover data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
        >
          <DayPicker
            mode="single"
            selected={value}
            onSelect={onChange}
            timeZone={KST}
            locale={ko}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
