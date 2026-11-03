import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCollectionTrend } from "../../api/collections";
import type {
  CollectionTrendResponse,
  StatsRange,
} from "../../api/collections";
import Card from "../../components/Card";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { formatCount } from "../../lib/format";
import { formatMonthDay } from "../../lib/time";
import { RANGE_OPTIONS } from "./options";

type CollectionTrendCardProps = {
  range: StatsRange;
  onRangeChange: (range: StatsRange) => void;
  className?: string;
};

/**
 * 선 하나의 모양. 색은 `index.css` 토큰(CSS 변수)이라 다크 모드에서도 따로 바꾸지 않는다.
 * 합계는 종 색과 겹치지 않게 점선으로 그린다.
 */
const SERIES = [
  {
    key: "starfish",
    name: "불가사리",
    color: "var(--color-starfish)",
    dash: undefined,
  },
  {
    key: "sea_urchin",
    name: "성게",
    color: "var(--color-urchin)",
    dash: undefined,
  },
  { key: "total", name: "합계", color: "var(--color-fg-muted)", dash: "4 4" },
] as const;

/** 축·격자·툴팁 공통 모양 */
const AXIS_TICK = { fill: "var(--color-fg-muted)", fontSize: 12 };

/**
 * 날짜별 수거 추이 꺾은선 그래프(Recharts). Figma 통계 "수거 추이"(67:1750)
 *
 * 그래프는 스크린 리더에서 숨기고, 기간 합계를 보이지 않는 글자로 둬서 숫자를 읽을 수 있게 한다.
 */
export default function CollectionTrendCard({
  range,
  onRangeChange,
  className,
}: CollectionTrendCardProps) {
  const trend = useCollectionTrend(range);

  return (
    <Card
      title="수거 추이"
      className={className}
      actions={
        <SegmentedControl
          label="추이 기간"
          value={range}
          options={RANGE_OPTIONS}
          onChange={onRangeChange}
        />
      }
    >
      {trend.isPending ? (
        <LoadingState skeleton={<Skeleton className="h-64 rounded-card" />} />
      ) : trend.isError ? (
        <ErrorState
          error={trend.error}
          onRetry={() => void trend.refetch()}
          retrying={trend.isFetching}
        />
      ) : (
        <TrendChart trend={trend.data} />
      )}
    </Card>
  );
}

function TrendChart({ trend }: { trend: CollectionTrendResponse }) {
  const totals = trend.days.reduce(
    (sum, day) => ({
      starfish: sum.starfish + day.starfish,
      sea_urchin: sum.sea_urchin + day.sea_urchin,
      total: sum.total + day.total,
    }),
    { starfish: 0, sea_urchin: 0, total: 0 },
  );

  return (
    <div>
      <div className="h-64" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={trend.days}
            margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
          >
            <CartesianGrid stroke="var(--color-border)" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={formatMonthDay}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: "var(--color-border)" }}
              minTickGap={16}
            />
            <YAxis
              allowDecimals={false}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            <Tooltip
              labelFormatter={(label) => formatMonthDay(String(label))}
              formatter={(value) => `${formatCount(Number(value))}마리`}
              contentStyle={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
                borderRadius: 8,
                color: "var(--color-fg)",
                fontSize: 13,
              }}
              labelStyle={{ color: "var(--color-fg)", fontWeight: 700 }}
            />
            <Legend wrapperStyle={{ fontSize: 13, color: "var(--color-fg)" }} />
            {SERIES.map((series) => (
              <Line
                key={series.key}
                dataKey={series.key}
                name={series.name}
                // 꺾은선 그래프: 날짜별 값을 점으로 찍고 직선으로 잇는다.
                type="linear"
                stroke={series.color}
                strokeWidth={2}
                strokeDasharray={series.dash}
                dot={{ r: 3, strokeWidth: 0, fill: series.color }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="sr-only">
        기간 합계 {formatCount(totals.total)}마리 (불가사리{" "}
        {formatCount(totals.starfish)}, 성게 {formatCount(totals.sea_urchin)})
      </p>
    </div>
  );
}
