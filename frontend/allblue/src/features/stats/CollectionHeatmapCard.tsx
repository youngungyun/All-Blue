import { useCollectionHeatmap } from "../../api/collections";
import type {
  CollectionHeatmapResponse,
  StatsRange,
} from "../../api/collections";
import Card from "../../components/Card";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { cn } from "../../lib/cn";
import { heatLevel, heatmapByWeekday, heatMax } from "../../lib/heatmap";
import type { HeatLevel } from "../../lib/heatmap";
import { formatMonthDay } from "../../lib/time";
import { RANGE_OPTIONS, SPECIES_OPTIONS } from "./options";
import type { SpeciesFilter } from "./useStatsFilters";

type CollectionHeatmapCardProps = {
  range: StatsRange;
  onRangeChange: (range: StatsRange) => void;
  species: SpeciesFilter;
  onSpeciesChange: (species: SpeciesFilter) => void;
  className?: string;
};

/** 색 단계 → 칸 배경. 아직 지나지 않은 시간대는 점선 빈칸 */
const LEVEL_CLASS: Record<Exclude<HeatLevel, null>, string> = {
  0: "bg-heat-0",
  1: "bg-heat-1",
  2: "bg-heat-2",
  3: "bg-heat-3",
  4: "bg-heat-4",
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/**
 * 시간대(0~23시)별 수거 히트맵. Figma 통계 "시간대별 수거 히트맵"(67:1750)
 *
 * 7일은 날짜별로 7줄, 30일은 세로로 너무 길어지지 않게 와이어프레임처럼 같은 요일·시간대를 더해 요일(월~일) 7줄로 그린다.
 * 30일 칸은 여러 날을 합친 값이라 툴팁에 합계라고 적는다.
 * 라이브러리 없이 표로 그린다. 날짜(요일)가 행 머리글, 시간이 열 머리글이라 스크린 리더가 칸마다 날짜·시간·수를 읽는다.
 * 표는 카드 폭에 맞추고 칸은 정사각형으로 줄인다. 데스크톱(추이 카드와 나란히)에서는 카드 높이를 채운다.
 */
export default function CollectionHeatmapCard({
  range,
  onRangeChange,
  species,
  onSpeciesChange,
  className,
}: CollectionHeatmapCardProps) {
  const heatmap = useCollectionHeatmap(
    range,
    species === "all" ? null : species,
  );

  return (
    <Card
      title="시간대별 수거 히트맵"
      className={className}
      actions={
        <>
          <SegmentedControl
            label="히트맵 종"
            value={species}
            options={SPECIES_OPTIONS}
            onChange={onSpeciesChange}
          />
          <SegmentedControl
            label="히트맵 기간"
            value={range}
            options={RANGE_OPTIONS}
            onChange={onRangeChange}
          />
        </>
      }
    >
      {heatmap.isPending ? (
        <LoadingState skeleton={<Skeleton className="h-56 rounded-card" />} />
      ) : heatmap.isError ? (
        <ErrorState
          error={heatmap.error}
          onRetry={() => void heatmap.refetch()}
          retrying={heatmap.isFetching}
        />
      ) : (
        <HeatmapTable heatmap={heatmap.data} />
      )}
    </Card>
  );
}

/** 표 한 줄. 7일은 날짜, 30일은 요일 */
type TableRow = {
  /** 행 머리글 */
  label: string;
  /** 칸 설명(title) 앞에 붙는 이름. 예: `"10-15"`, `"월요일"` */
  name: string;
  counts: (number | null)[];
};

function tableRows(heatmap: CollectionHeatmapResponse): TableRow[] {
  if (heatmap.range === "30d") {
    return heatmapByWeekday(heatmap.rows).map((row) => ({
      label: row.weekday,
      name: `${row.weekday}요일`,
      counts: row.counts,
    }));
  }
  return heatmap.rows.map((row) => ({
    label: formatMonthDay(row.date),
    name: formatMonthDay(row.date),
    counts: row.counts,
  }));
}

function HeatmapTable({ heatmap }: { heatmap: CollectionHeatmapResponse }) {
  const rows = tableRows(heatmap);
  const summed = heatmap.range === "30d";
  const max = heatMax(rows);

  return (
    // 데스크톱에서는 옆의 수거 추이 카드와 높이가 같아지므로, 남는 높이를 표가 채운다.
    <div className="flex flex-1 flex-col gap-3">
      {/* 표 폭을 카드에 맞추고(table-fixed) 칸은 정사각형으로 줄인다. 좁은 화면에서도 칸이 세로로 길쭉해지지 않는다. */}
      <div className="flex flex-1 flex-col">
        <table className="w-full flex-1 table-fixed border-separate border-spacing-0.5 text-caption text-fg-muted tablet:border-spacing-1">
          <colgroup>
            <col className="w-10 tablet:w-12" />
          </colgroup>
          <caption className="sr-only">
            {heatmap.range === "30d" ? "요일별" : "날짜별"}·시간대별 수거 수.
            가장 많은 칸은 {max}건
          </caption>
          <thead>
            <tr>
              <td />
              {HOURS.map((hour) => (
                <th
                  key={hour}
                  scope="col"
                  className="overflow-visible p-0 font-normal whitespace-nowrap"
                >
                  {/* 3시간마다만 글자를 보여 준다. 나머지는 스크린 리더용 */}
                  <span className={hour % 3 === 0 ? undefined : "sr-only"}>
                    {hour}
                  </span>
                  <span className="sr-only">시</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th
                  scope="row"
                  className="pr-2 text-right font-normal whitespace-nowrap tabular-nums"
                >
                  {row.label}
                </th>
                {HOURS.map((hour) => {
                  const count = row.counts[hour] ?? null;
                  const level = heatLevel(count, max);
                  const label =
                    count === null
                      ? `${row.name} ${hour}시 · 아직 지나지 않음`
                      : summed
                        ? `${row.name} ${hour}시 · ${count}건 (최근 30일 합계)`
                        : `${row.name} ${hour}시 · ${count}건`;
                  return (
                    <td
                      key={hour}
                      title={label}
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
                            : LEVEL_CLASS[level],
                        )}
                      />
                      <span className="sr-only">
                        {count === null
                          ? "아직 지나지 않음"
                          : summed
                            ? `${count}건, 최근 30일 합계`
                            : `${count}건`}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <HeatmapLegend />
    </div>
  );
}

/** 색 범례. 색만으로 구분하지 않도록 양 끝에 글자를 둔다. */
function HeatmapLegend() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-wrap items-center gap-2 text-label text-fg-muted"
    >
      {/* 색과 글자가 따로 줄바꿈되지 않게 묶는다. */}
      <span className="inline-flex items-center gap-2 whitespace-nowrap">
        <span>적음</span>
        {([0, 1, 2, 3, 4] as const).map((level) => (
          <span
            key={level}
            className={cn("size-4 rounded-cell", LEVEL_CLASS[level])}
          />
        ))}
        <span>많음</span>
      </span>
      <span className="inline-flex items-center gap-2 whitespace-nowrap tablet:ml-3">
        <span className="size-4 rounded-cell border border-dashed border-border" />
        <span>아직 지나지 않은 시간</span>
      </span>
    </div>
  );
}
