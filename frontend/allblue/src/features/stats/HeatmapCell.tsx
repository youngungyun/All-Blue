import { cn } from "../../lib/cn";
import {
  HEAT_LEVEL_CLASS,
  heatLevel,
  heatmapCellText,
  heatmapCellTitle,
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
 * 히트맵 칸 하나. 색 칸은 눈으로만 보고, 값은 같은 칸의 보이지 않는 글자로 스크린 리더에 전한다.
 */
export default function HeatmapCell({
  rowName,
  hour,
  count,
  max,
  summed,
}: HeatmapCellProps) {
  const level = heatLevel(count, max);

  return (
    <td
      title={heatmapCellTitle(rowName, hour, count, summed)}
      className="relative p-0 desktop:h-3"
    >
      <div
        aria-hidden="true"
        className={cn(
          // 모바일 칸은 9px 남짓이라 4px 모서리면 동그랗게 보여 덜 둥글게 한다.
          // 한 줄 배치(데스크톱 미만)는 정사각형, 데스크톱은 칸(td)에 꽉 차게 붙어 카드 높이를 채운다. td 안에서 h-full은 높이를 받지 못한다.
          "aspect-square w-full rounded-xs tablet:rounded-cell desktop:absolute desktop:inset-0 desktop:aspect-auto",
          level === null
            ? "border border-dashed border-border"
            : HEAT_LEVEL_CLASS[level],
        )}
      />
      <span className="sr-only">{heatmapCellText(count, summed)}</span>
    </td>
  );
}
