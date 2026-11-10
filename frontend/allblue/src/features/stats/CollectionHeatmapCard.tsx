import { Tooltip } from "radix-ui";
import { useCollectionHeatmap } from "../../api/collections";
import type { CollectionHeatmapResponse } from "../../api/collections";
import Card from "../../components/Card";
import QueryBoundary from "../../components/QueryBoundary";
import Skeleton from "../../components/Skeleton";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { cn } from "../../lib/cn";
import { HEAT_LEVEL_CLASS, heatmapRows, heatMax } from "../../lib/heatmap";
import { useStreamEventCount } from "../../realtime/useStreamEventCount";
import HeatmapCell from "./HeatmapCell";
import { RANGE_OPTIONS, SPECIES_OPTIONS } from "./options";
import { useHeatmapFilters } from "./useStatsFilters";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/**
 * 시간대(0~23시)별 수거 히트맵. Figma 통계 "시간대별 수거 히트맵"(67:1750)
 *
 * 7일은 날짜별로 7줄, 30일은 세로로 너무 길어지지 않게 와이어프레임처럼 같은 요일·시간대를 더해 요일(월~일) 7줄로 그린다.
 * 새 수거로 합계가 늘면 카드 배경이 잠시 강조된다.
 * 칸에 마우스를 올리거나 칸을 꾹 누르면 값을 툴팁으로 보여 준다. 30일 칸은 여러 날을 합친 값이라 툴팁에 합계라고 적는다.
 * 라이브러리 없이 표로 그린다. 날짜(요일)가 행 머리글, 시간이 열 머리글이라 스크린 리더가 칸마다 날짜·시간·수를 읽는다.
 * 표는 카드 폭에 맞추고 칸은 정사각형으로 줄인다. 데스크톱(추이 카드와 나란히)에서는 카드 높이를 채운다.
 */
export default function CollectionHeatmapCard() {
  const [{ heatmapRange: range, heatmapSpecies: species }, setFilters] =
    useHeatmapFilters();
  const heatmap = useCollectionHeatmap(
    range,
    species === "all" ? null : species,
  );
  // 지금 고른 종의 수거일 때만 돈다.
  const highlightCount = useStreamEventCount(
    (notice) =>
      notice.type === "collection" &&
      (species === "all" || notice.event.species === species),
  );

  return (
    <Card
      title="시간대별 수거 히트맵"
      highlightCount={highlightCount}
      actions={
        <>
          <SegmentedControl
            label="히트맵 종"
            value={species}
            options={SPECIES_OPTIONS}
            onChange={(heatmapSpecies) => void setFilters({ heatmapSpecies })}
          />
          <SegmentedControl
            label="히트맵 기간"
            value={range}
            options={RANGE_OPTIONS}
            onChange={(heatmapRange) => void setFilters({ heatmapRange })}
          />
        </>
      }
    >
      <QueryBoundary
        query={heatmap}
        skeleton={<Skeleton className="h-56 rounded-card" />}
      >
        {(data) => <HeatmapTable heatmap={data} />}
      </QueryBoundary>
    </Card>
  );
}

function HeatmapTable({ heatmap }: { heatmap: CollectionHeatmapResponse }) {
  const rows = heatmapRows(heatmap);
  const summed = heatmap.range === "30d";
  const max = heatMax(rows);

  return (
    // 데스크톱에서는 옆의 수거 추이 카드와 높이가 같아지므로, 남는 높이를 표가 채운다.
    <div className="flex flex-1 flex-col gap-3">
      {/*
        표 폭을 카드에 맞추고(table-fixed) 칸은 정사각형으로 줄인다. 좁은 화면에서도 칸이 세로로 길쭉해지지 않는다.
        태블릿보다 좁으면 24칸이 9px 안팎으로 줄어서, 표에 최소 폭(칸 약 16px)을 두고 가로로 넘겨 보게 한다.
        날짜(요일) 머리글은 넘겨도 왼쪽에 붙어 있다.
      */}
      {/* 태블릿 이상은 스크롤이 필요 없다. overflow를 풀어 둬야 데스크톱에서 카드 높이를 채울 때 세로 스크롤바·잘림이 생기지 않는다. */}
      <div className="flex flex-1 flex-col overflow-x-auto tablet:overflow-visible">
        {/* 칸을 옮겨 다닐 때 옆 칸을 가리지 않도록 툴팁 내용 위에 머무르는 동작을 끈다. */}
        <Tooltip.Provider delayDuration={200} disableHoverableContent>
          <table className="w-full min-w-120 flex-1 table-fixed border-separate border-spacing-0.5 text-caption text-fg-muted tablet:min-w-0 tablet:border-spacing-1">
            <colgroup>
              <col className="w-10 tablet:w-12" />
            </colgroup>
            <caption className="sr-only">
              {heatmap.range === "30d" ? "요일별" : "날짜별"}·시간대별 수거 수.
              가장 많은 칸은 {max}건
            </caption>
            <thead>
              <tr>
                <td className="sticky left-0 z-10 bg-surface" />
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
                    // 가로로 넘길 때 날짜가 칸에 가려지지 않게 카드 배경을 깔고 왼쪽에 붙인다.
                    className="sticky left-0 z-10 bg-surface pr-2 text-right font-normal whitespace-nowrap tabular-nums"
                  >
                    {row.label}
                  </th>
                  {HOURS.map((hour) => (
                    <HeatmapCell
                      key={hour}
                      rowName={row.name}
                      hour={hour}
                      count={row.counts[hour] ?? null}
                      max={max}
                      summed={summed}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Tooltip.Provider>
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
            className={cn("size-4 rounded-cell", HEAT_LEVEL_CLASS[level])}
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
