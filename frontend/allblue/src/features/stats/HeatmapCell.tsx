import PressTooltip from "../../components/ui/PressTooltip";
import { cn } from "../../lib/cn";
import {
  HEAT_LEVEL_CLASS,
  heatLevel,
  heatmapCellText,
  heatmapCellTitle,
  heatmapCellTooltip,
} from "../../lib/heatmap";

type HeatmapCellProps = {
  /** 줄 이름. 툴팁에 쓴다. 예: `"10-15"`, `"월요일"` */
  rowName: string;
  /** 시간대(0~23시) */
  hour: number;
  /** 그 칸의 수거 수. null이면 아직 지나지 않은 시간대 */
  count: number | null;
  /** 히트맵 전체의 최댓값. 색 단계를 정한다. */
  max: number;
  /** 여러 날을 합친 값인지(30일 요일별) */
  summed: boolean;
};

/**
 * 히트맵 칸 하나. 색 칸에 마우스를 올리거나 꾹 누르면 시간대와 수거 수를 두 줄 툴팁으로 보여 주고, 같은 값을 보이지 않는 글자로 스크린 리더에 전한다.
 * 부모에 `Tooltip.Provider`가 있어야 한다.
 */
export default function HeatmapCell({
  rowName,
  hour,
  count,
  max,
  summed,
}: HeatmapCellProps) {
  const level = heatLevel(count, max);
  const title = heatmapCellTitle(rowName, hour, count, summed);
  const tooltip = heatmapCellTooltip(rowName, hour, count, summed);

  return (
    <td className="relative p-0 desktop:h-3">
      <PressTooltip
        content={
          <span className="flex flex-col">
            <span>{tooltip.time}</span>
            <span>{tooltip.value}</span>
          </span>
        }
        side="top"
      >
        {/* 마우스·터치로 값을 보는 칸이다. 스크린 리더는 아래 글자를 읽으므로 숨기고, 168칸이 Tab 순서에 들어가지 않게 한다. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          aria-label={title}
          className={cn(
            // 모바일 칸은 9px 남짓이라 4px 모서리면 동그랗게 보여 덜 둥글게 한다.
            // 한 줄 배치(데스크톱 미만)는 정사각형, 데스크톱은 칸(td)에 꽉 차게 붙어 카드 높이를 채운다. td 안에서 h-full은 높이를 받지 못한다.
            // 눌러도 동작이 없는 칸이라, 버튼에 붙는 손가락 커서를 쓰지 않는다.
            "block aspect-square w-full cursor-default rounded-xs tablet:rounded-cell desktop:absolute desktop:inset-0 desktop:aspect-auto",
            level === null
              ? "border border-dashed border-border"
              : HEAT_LEVEL_CLASS[level],
          )}
        />
      </PressTooltip>
      <span className="sr-only">{heatmapCellText(count, summed)}</span>
    </td>
  );
}
