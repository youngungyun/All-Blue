import { useCollectionSummary } from "../../api/collections";
import type { CollectionSummaryResponse } from "../../api/collections";
import Card from "../../components/Card";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import RollingNumber from "../../components/RollingNumber";
import { cn } from "../../lib/cn";
import { SPECIES_LABEL } from "../../lib/labels";

type CollectionSummaryCardProps = {
  className?: string;
};

/**
 * 오늘·이번 주 수거 요약. Figma 메인 "수거 요약"(67:356)
 *
 * 새 수거가 오면 SSE `collection` 이벤트가 쿼리를 무효화하고, 바뀐 숫자는 위로 올라가며 바뀐다(`RollingNumber`).
 * 0건은 빈 상태 문구 대신 0을 그대로 보여 준다(관제 화면에서 "아직 없음"도 정보다).
 */
export default function CollectionSummaryCard({
  className,
}: CollectionSummaryCardProps) {
  const summary = useCollectionSummary();

  return (
    <Card title="수거 요약" className={className}>
      {summary.isPending ? (
        <LoadingState
          skeleton={
            <div className="flex flex-col gap-3">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-10" />
              ))}
            </div>
          }
        />
      ) : summary.isError ? (
        <ErrorState
          error={summary.error}
          onRetry={() => void summary.refetch()}
          retrying={summary.isFetching}
        />
      ) : (
        <SummaryBody summary={summary.data} />
      )}
    </Card>
  );
}

/** 총계 두 개와 종별 표 */
function SummaryBody({ summary }: { summary: CollectionSummaryResponse }) {
  return (
    <div className="grid flex-1 gap-4 desktop:grid-cols-[16rem_1fr] desktop:gap-8">
      <dl className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-1 desktop:grid-rows-2">
        <TotalTile label="오늘 총 수거량" count={summary.today.total} />
        <TotalTile label="이번 주 총 수거량" count={summary.this_week.total} />
      </dl>
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="text-label font-bold text-fg">종별 수거량</h3>
        <table className="w-full text-body desktop:h-full">
          <thead>
            <tr className="border-b border-border text-label text-fg-muted">
              <th scope="col" className="py-2 text-left font-medium">
                종
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                오늘
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                이번 주
              </th>
            </tr>
          </thead>
          <tbody>
            {(["starfish", "sea_urchin"] as const).map((species) => (
              <tr key={species} className="border-b border-border">
                <th scope="row" className="py-3 text-left font-normal">
                  <SpeciesName species={species} />
                </th>
                <td className="py-3 text-right">
                  <RollingNumber value={summary.today[species]} />
                </td>
                <td className="py-3 text-right">
                  <RollingNumber value={summary.this_week[species]} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <th scope="row" className="py-3 text-left">
                합계
              </th>
              <td className="py-3 text-right">
                <RollingNumber value={summary.today.total} />
              </td>
              <td className="py-3 text-right">
                <RollingNumber value={summary.this_week.total} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/** 큰 숫자 하나. 단위 "마리"를 함께 쓴다. */
function TotalTile({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex flex-col justify-center gap-1 rounded-card border border-border p-4">
      <dt className="text-label text-fg-muted">{label}</dt>
      <dd className="flex items-baseline gap-1">
        <span className="text-kpi-lg font-bold text-fg tabular-nums">
          <RollingNumber value={count} />
        </span>
        <span className="text-label text-fg-muted">마리</span>
      </dd>
    </div>
  );
}

/** 종 이름. 차트 색 점을 붙이되 색만으로 구분하지 않도록 이름을 함께 쓴다. */
function SpeciesName({ species }: { species: "starfish" | "sea_urchin" }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          species === "starfish" ? "bg-starfish" : "bg-urchin",
        )}
      />
      {SPECIES_LABEL[species]}
    </span>
  );
}
