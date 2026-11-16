import { CheckCheck, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import Card from "../../components/Card";
import EmptyState from "../../components/EmptyState";
import QueryBoundary from "../../components/QueryBoundary";
import SkeletonRows from "../../components/SkeletonRows";
import DateRangePicker from "../../components/ui/DateRangePicker";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { cn } from "../../lib/cn";
import { collectionExportUrl } from "../../api/collections";
import { formatKstDate, kstDateToDate, kstToday } from "../../lib/time";
import {
  selectUnreadCount,
  useNotificationStore,
} from "../../stores/notificationStore";
import CollectionExportLink from "./CollectionExportLink";
import CollectionRecordsTable from "./CollectionRecordsTable";
import LiveSyncIndicator from "./LiveSyncIndicator";
import { ORDER_OPTIONS, SPECIES_OPTIONS } from "./options";
import QuickRangeButtons from "./QuickRangeButtons";
import { useCollectionPaging } from "./useCollectionPaging";
import { useCollectionParam, useRecordsFilters } from "./useStatsFilters";
import type { RecordsFilters } from "./useStatsFilters";

type CollectionRecordsCardProps = {
  className?: string;
};

/** 이전·다음 버튼 공통 모양 */
const PAGER_BUTTON_CLASS =
  "inline-flex h-(--layout-control-height) items-center gap-1 rounded-control border border-border px-3 text-body text-fg transition-colors duration-150 hover:bg-surface-muted disabled:text-fg-disabled disabled:hover:bg-transparent";

/**
 * 수거 기록 표. Figma 통계 "해양생물 수거 기록"(67:7559)
 *
 * - 조건(기간, 종, 정렬)은 URL에 남고, 바뀌면 첫 페이지부터 다시 받는다.
 * - "오늘·1주·1달"은 오늘(KST)까지의 기간을 한 번에 고른다.
 * - 이전/다음은 커서 페이지를 앞뒤로 오간다. 이미 받은 페이지는 다시 부르지 않는다.
 * - 새 수거는 SSE가 쿼리를 무효화해 다시 받고, 헤더 알림에서 아직 확인하지 않은 기록에는 "신규"를 붙인다.
 * - "모두 확인"은 헤더 알림을 전부 확인한 것으로 바꿔 "신규" 표시를 한 번에 지운다.
 */
export default function CollectionRecordsCard({
  className,
}: CollectionRecordsCardProps) {
  const [filters, setFilters] = useRecordsFilters();
  const [, setCollection] = useCollectionParam();
  const markRead = useNotificationStore((state) => state.markRead);
  const markAllRead = useNotificationStore((state) => state.markAllRead);
  const unread = useNotificationStore(selectUnreadCount);
  const onFiltersChange = (next: Partial<RecordsFilters>) =>
    void setFilters(next);
  const onOpen = (id: number) => {
    markRead(id);
    void setCollection({ collection: id });
  };
  const { params, records, page, pageIndex, hasNext, goPrevious, goNext } =
    useCollectionPaging(filters);

  return (
    <Card
      title="해양생물 수거 기록"
      className={className}
      actions={<LiveSyncIndicator />}
    >
      <div className="flex flex-wrap items-end gap-3">
        <DateRangePicker
          label="기간"
          // 미래의 수거 기록은 없으므로 오늘(KST)까지만 고르게 한다.
          maxDate={kstToday()}
          value={
            filters.from
              ? {
                  from: kstDateToDate(filters.from),
                  to: filters.to ? kstDateToDate(filters.to) : undefined,
                }
              : undefined
          }
          onChange={(range) =>
            onFiltersChange({
              from: range?.from ? formatKstDate(range.from) : null,
              to: range?.to ? formatKstDate(range.to) : null,
            })
          }
        />
        <QuickRangeButtons
          from={filters.from}
          to={filters.to}
          onSelect={onFiltersChange}
        />
        <SegmentedControl
          label="종류"
          value={filters.species}
          options={SPECIES_OPTIONS}
          onChange={(species) => onFiltersChange({ species })}
        />
        <SegmentedControl
          label="정렬"
          value={filters.order}
          options={ORDER_OPTIONS}
          onChange={(order) => onFiltersChange({ order })}
        />
        <button
          type="button"
          onClick={() =>
            onFiltersChange({
              species: "all",
              order: "desc",
              from: null,
              to: null,
            })
          }
          className="inline-flex h-(--layout-control-height) items-center gap-2 rounded-control border border-border px-3 text-body text-fg-muted transition-colors duration-150 hover:text-fg"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          초기화
        </button>
        {/* 헤더 알림의 "전부 확인"과 같다. 확인하지 않은 수거가 없으면 누를 수 없다. */}
        <button
          type="button"
          onClick={markAllRead}
          disabled={unread === 0}
          className="inline-flex h-(--layout-control-height) items-center gap-2 rounded-control border border-border px-3 text-body text-fg-muted transition-colors duration-150 hover:text-fg disabled:cursor-not-allowed disabled:text-fg-disabled disabled:hover:text-fg-disabled"
        >
          <CheckCheck className="size-4" aria-hidden="true" />
          모두 확인
        </button>
        <CollectionExportLink
          href={collectionExportUrl(params)}
          empty={records.data?.pages[0]?.items.length === 0}
        />
      </div>

      <QueryBoundary
        query={records}
        skeleton={
          <div className="flex flex-col gap-2">
            <SkeletonRows count={5} className="h-11" />
          </div>
        }
      >
        {() =>
          !page || page.items.length === 0 ? (
            <EmptyState message="조건에 맞는 수거 기록이 없습니다." />
          ) : (
            // 조건을 바꾼 직후에는 새 결과가 올 때까지 이전 행을 흐리게 남겨 둔다(높이가 그대로라 화면이 튀지 않음).
            <div
              aria-busy={records.isPlaceholderData}
              className={cn(
                "transition-opacity duration-150",
                records.isPlaceholderData && "opacity-50",
              )}
            >
              <CollectionRecordsTable items={page.items} onOpen={onOpen} />
            </div>
          )
        }
      </QueryBoundary>

      <nav
        aria-label="수거 기록 페이지"
        className="flex items-center justify-end gap-2"
      >
        <span className="mr-auto text-label text-fg-muted tabular-nums">
          {pageIndex + 1}페이지
        </span>
        <button
          type="button"
          onClick={goPrevious}
          disabled={pageIndex === 0}
          className={PAGER_BUTTON_CLASS}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          이전
        </button>
        <button
          type="button"
          onClick={() => void goNext()}
          disabled={!hasNext || records.isFetchingNextPage}
          className={PAGER_BUTTON_CLASS}
        >
          다음
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </nav>
    </Card>
  );
}
