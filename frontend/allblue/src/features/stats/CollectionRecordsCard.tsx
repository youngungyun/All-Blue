import { ChevronLeft, ChevronRight, Download, RotateCcw } from "lucide-react";
import { Tooltip } from "radix-ui";
import { useState } from "react";
import { collectionExportUrl, useCollections } from "../../api/collections";
import type { Collection, CollectionListParams } from "../../api/collections";
import Card from "../../components/Card";
import EmptyState from "../../components/EmptyState";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import DateRangePicker from "../../components/ui/DateRangePicker";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { cn } from "../../lib/cn";
import { formatDepth } from "../../lib/format";
import { SPECIES_LABEL } from "../../lib/labels";
import {
  formatKstDate,
  formatKstSeconds,
  kstDateToDate,
  kstToday,
  kstDateDaysAgo,
  kstDayBounds,
} from "../../lib/time";
import { useConnectionStore } from "../../stores/connectionStore";
import { useNotificationStore } from "../../stores/notificationStore";
import { ORDER_OPTIONS, SPECIES_OPTIONS } from "./options";
import type { SpeciesFilter } from "./useStatsFilters";

type CollectionRecordsCardProps = {
  filters: {
    species: SpeciesFilter;
    order: "asc" | "desc";
    from: string | null;
    to: string | null;
  };
  onFiltersChange: (
    next: Partial<CollectionRecordsCardProps["filters"]>,
  ) => void;
  /** 상세 보기 버튼을 누르면 그 기록의 id로 부른다. */
  onOpen: (id: number) => void;
  className?: string;
};

/** 빠른 기간 버튼. `days`일 전부터 오늘까지(오늘 포함) */
const QUICK_RANGES = [
  { label: "오늘", days: 0 },
  { label: "1주", days: 6 },
  { label: "1달", days: 29 },
] as const;

/**
 * 수거 기록 표. Figma 통계 "해양생물 수거 기록"(67:7559)
 *
 * - 조건(기간, 종, 정렬)은 URL에 남고, 바뀌면 첫 페이지부터 다시 받는다.
 * - "오늘·1주·1달"은 오늘(KST)까지의 기간을 한 번에 고른다.
 * - 이전/다음은 커서 페이지를 앞뒤로 오간다. 이미 받은 페이지는 다시 부르지 않는다.
 * - 새 수거는 SSE가 쿼리를 무효화해 다시 받고, 헤더 알림에서 아직 확인하지 않은 기록에는 "신규"를 붙인다.
 */
export default function CollectionRecordsCard({
  filters,
  onFiltersChange,
  onOpen,
  className,
}: CollectionRecordsCardProps) {
  const server = useConnectionStore((state) => state.server);
  const params: CollectionListParams = {
    order: filters.order,
    species: filters.species === "all" ? undefined : filters.species,
    from: filters.from ? kstDayBounds(filters.from).start : undefined,
    to: filters.to ? kstDayBounds(filters.to).end : undefined,
  };
  const today = kstDateDaysAgo(0);
  const paramsKey = JSON.stringify(params);
  // 조건이 바뀌면 첫 페이지로 돌아간다(렌더 중에 맞춘다).
  const [paging, setPaging] = useState({ key: paramsKey, index: 0 });
  const pageIndex = paging.key === paramsKey ? paging.index : 0;
  const records = useCollections(params);

  const page = records.data?.pages[pageIndex];
  const hasNext =
    records.data !== undefined &&
    (pageIndex < records.data.pages.length - 1 || records.hasNextPage);

  const goNext = async () => {
    if (records.data && pageIndex >= records.data.pages.length - 1) {
      await records.fetchNextPage();
    }
    setPaging({ key: paramsKey, index: pageIndex + 1 });
  };

  return (
    <Card
      title="해양생물 수거 기록"
      className={className}
      actions={
        server === "normal" && (
          <span className="inline-flex items-center gap-2 text-caption text-fg-muted">
            {/* 헤더 연결 상태 배지와 같은 박동. 움직임 줄이기 설정이면 멈춘다. */}
            <span aria-hidden="true" className="relative size-2 shrink-0">
              <span className="absolute inset-0 animate-heartbeat-ring rounded-full bg-ok motion-reduce:hidden" />
              <span className="absolute inset-0 animate-heartbeat rounded-full bg-ok motion-reduce:animate-none" />
            </span>
            실시간 동기화 중
          </span>
        )
      }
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
        <div
          role="group"
          aria-label="빠른 기간"
          className="inline-flex h-(--layout-control-height) items-center gap-1 rounded-control border border-border p-1"
        >
          {QUICK_RANGES.map((range) => {
            const from = kstDateDaysAgo(range.days);
            const active = filters.from === from && filters.to === today;
            return (
              <button
                key={range.label}
                type="button"
                aria-pressed={active}
                onClick={() => onFiltersChange({ from, to: today })}
                className="h-full cursor-pointer rounded-control px-3 text-label whitespace-nowrap text-fg-muted transition-colors duration-150 hover:text-fg aria-pressed:bg-inverse aria-pressed:font-bold aria-pressed:text-inverse-fg"
              >
                {range.label}
              </button>
            );
          })}
        </div>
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
        <ExportLink
          href={collectionExportUrl(params)}
          empty={records.data?.pages[0]?.items.length === 0}
        />
      </div>

      {records.isPending ? (
        <LoadingState
          skeleton={
            <div className="flex flex-col gap-2">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-11" />
              ))}
            </div>
          }
        />
      ) : records.isError ? (
        <ErrorState
          error={records.error}
          onRetry={() => void records.refetch()}
          retrying={records.isFetching}
        />
      ) : !page || page.items.length === 0 ? (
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
          <RecordsTable items={page.items} onOpen={onOpen} />
        </div>
      )}

      <nav
        aria-label="수거 기록 페이지"
        className="flex items-center justify-end gap-2"
      >
        <span className="mr-auto text-label text-fg-muted tabular-nums">
          {pageIndex + 1}페이지
        </span>
        <button
          type="button"
          onClick={() => setPaging({ key: paramsKey, index: pageIndex - 1 })}
          disabled={pageIndex === 0}
          className="inline-flex h-(--layout-control-height) items-center gap-1 rounded-control border border-border px-3 text-body text-fg transition-colors duration-150 hover:bg-surface-muted disabled:text-fg-disabled disabled:hover:bg-transparent"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          이전
        </button>
        <button
          type="button"
          onClick={() => void goNext()}
          disabled={!hasNext || records.isFetchingNextPage}
          className="inline-flex h-(--layout-control-height) items-center gap-1 rounded-control border border-border px-3 text-body text-fg transition-colors duration-150 hover:bg-surface-muted disabled:text-fg-disabled disabled:hover:bg-transparent"
        >
          다음
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </nav>
    </Card>
  );
}

function RecordsTable({
  items,
  onOpen,
}: {
  items: Collection[];
  onOpen: (id: number) => void;
}) {
  const unreadIds = useNotificationStore((state) => state.items);

  return (
    <div className="overflow-x-auto">
      {/* 강조한 줄의 배경 안쪽에 글자가 붙지 않도록 칸마다 좌우 여백을 둔다. */}
      <table className="w-full text-body [&_td]:px-3 [&_th]:px-3">
        <thead>
          <tr className="border-b border-border text-label text-fg-muted">
            <th scope="col" className="py-2 text-left font-medium">
              수거 시각
            </th>
            <th scope="col" className="py-2 text-left font-medium">
              종
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              수심
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              <span className="sr-only">상세</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const isNew = unreadIds.some(
              (notification) =>
                notification.id === item.id && !notification.read,
            );
            return (
              <tr
                key={item.id}
                className={cn(
                  "border-b border-border",
                  // 아직 확인하지 않은 새 수거는 줄 전체를 강조색으로 칠한다.
                  isNew && "bg-accent-subtle",
                )}
              >
                <td className="py-3 whitespace-nowrap tabular-nums">
                  {formatKstSeconds(item.collected_at)}
                  {isNew && (
                    <span className="ml-2 rounded-full border border-accent px-2 py-0.5 text-caption font-bold text-accent">
                      신규
                    </span>
                  )}
                </td>
                <td className="py-3">{SPECIES_LABEL[item.species]}</td>
                <td className="py-3 text-right tabular-nums">
                  {formatDepth(item.depth_m)}
                </td>
                <td className="py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onOpen(item.id)}
                    aria-label={`${formatKstSeconds(item.collected_at)} ${SPECIES_LABEL[item.species]} 상세 보기`}
                    className="rounded-control px-2 py-1 text-label font-bold text-accent transition-colors duration-150 hover:bg-accent-subtle"
                  >
                    상세 보기
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const EXPORT_CLASS =
  "inline-flex h-(--layout-control-height) items-center gap-2 rounded-control border border-border px-3 text-body tablet:ml-auto";

/**
 * 지금 고른 조건(기간·종·정렬)으로 전체 기록을 내려받는 링크. 페이지와 상관없다.
 * 조건에 맞는 기록이 없으면 비활성으로 두고, 마우스를 올리거나 포커스하면 이유를 툴팁으로 알린다.
 * 비활성 버튼(`disabled`)은 마우스 이벤트를 받지 않아 툴팁이 열리지 않으므로, 포커스할 수 있는 `aria-disabled` 요소로 둔다.
 */
function ExportLink({ href, empty }: { href: string; empty: boolean }) {
  const content = (
    <>
      <Download className="size-4" aria-hidden="true" />
      CSV 내보내기
    </>
  );

  if (!empty) {
    return (
      <a
        href={href}
        download
        className={cn(
          EXPORT_CLASS,
          "text-fg-muted transition-colors duration-150 hover:text-fg",
        )}
      >
        {content}
      </a>
    );
  }

  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <span
            role="link"
            aria-disabled="true"
            tabIndex={0}
            className={cn(EXPORT_CLASS, "cursor-not-allowed text-fg-disabled")}
          >
            {content}
          </span>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="bottom"
            sideOffset={6}
            collisionPadding={16}
            className="z-50 rounded-popover border border-border bg-surface px-3 py-2 text-label text-fg shadow-popover data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-fade-in data-[state=instant-open]:animate-fade-in"
          >
            내보낼 기록이 없습니다.
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
