import { useCollectionHeatmap } from "../../api/collections";
import type {
  CollectionHeatmapResponse,
  StatsRange,
} from "../../api/collections";
import Card from "../../components/Card";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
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
 * 라이브러리 없이 표로 그린다. 날짜(요일)가 행 머리글, 시간이 열 머리글이라 스크린 리더가 칸마다 날짜·시간·수를 읽는다.
 * 좁은 화면에서는 표만 가로로 스크롤한다.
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
        <LoadingState />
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
  const max = heatMax(rows);

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-1 text-caption text-fg-muted">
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
                  className="w-(--layout-heat-cell) font-normal"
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
                  return (
                    <td
                      key={hour}
                      title={
                        count === null
                          ? `${row.name} ${hour}시 · 아직 지나지 않음`
                          : `${row.name} ${hour}시 · ${count}건`
                      }
                      className={cn(
                        "size-(--layout-heat-cell) rounded-cell p-0",
                        level === null
                          ? "border border-dashed border-border"
                          : LEVEL_CLASS[level],
                      )}
                    >
                      <span className="sr-only">
                        {count === null ? "아직 지나지 않음" : `${count}건`}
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
      className="flex flex-wrap items-center gap-2 text-caption text-fg-muted"
    >
      <span>적음</span>
      {([0, 1, 2, 3, 4] as const).map((level) => (
        <span
          key={level}
          className={cn("size-3 rounded-cell", LEVEL_CLASS[level])}
        />
      ))}
      <span>많음</span>
      <span className="ml-3 size-3 rounded-cell border border-dashed border-border" />
      <span>아직 지나지 않은 시간</span>
    </div>
  );
}
