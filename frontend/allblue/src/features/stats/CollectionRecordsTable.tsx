import { useMemo } from "react";
import type { Collection } from "../../api/collections";
import { cn } from "../../lib/cn";
import { formatDepth } from "../../lib/format";
import { SPECIES_LABEL } from "../../lib/labels";
import { formatKstSeconds } from "../../lib/time";
import { useStreamNoticeKeys } from "../../realtime/useStreamNoticeKeys";
import { useNotificationStore } from "../../stores/notificationStore";

type CollectionRecordsTableProps = {
  /** 한 페이지의 수거 기록 */
  items: Collection[];
  /** 줄을 누르면 그 기록의 id로 부른다. */
  onOpen: (id: number) => void;
};

/**
 * 수거 기록 한 페이지의 표. 줄 어디를 눌러도 그 기록의 상세가 열린다.
 * 헤더 알림에서 아직 확인하지 않은 기록에는 "신규"를 붙인다(확인할 때까지).
 * 줄 배경 강조는 이 화면을 보는 동안 SSE로 받은 수거에만 한 번 준다. 확인하지 않았더라도 들어오기 전에 생긴 기록은
 * 화면에 들어올 때마다 다시 강조하지 않는다.
 */
export default function CollectionRecordsTable({
  items,
  onOpen,
}: CollectionRecordsTableProps) {
  const notifications = useNotificationStore((state) => state.items);
  const unreadIds = useMemo(
    () =>
      new Set(
        notifications
          .filter((notification) => !notification.read)
          .map((notification) => notification.id),
      ),
    [notifications],
  );
  const receivedIds = useStreamNoticeKeys((notice) =>
    notice.type === "collection" ? notice.event.id : null,
  );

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
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const isNew = unreadIds.has(item.id);
            return (
              <tr
                key={item.id}
                className={cn(
                  "border-b border-border transition-colors duration-150 hover:bg-surface-muted active:bg-border",
                  // 보는 중에 들어온 수거는 강조색으로 나타났다가 잠시 뒤 원래 배경으로 돌아온다(길이는 `index.css` 토큰).
                  // 애니메이션이 끝난 배경(forwards)이 줄의 hover 색을 덮지 않도록 줄이 아니라 칸에 건다.
                  receivedIds.has(item.id) && "[&>td]:animate-highlight-fade",
                )}
              >
                {/*
                  줄 어디를 눌러도 상세가 열리도록 칸마다 칸 전체를 덮는 버튼을 둔다.
                  덮는 기준을 tr이 아니라 td에 둔다. tr의 position: relative는 브라우저에 따라 무시되어
                  덮개가 표 밖까지 커질 수 있다.
                  첫 칸 버튼이 키보드·스크린 리더용이고, 나머지 칸 버튼은 마우스·터치용이라 숨긴다.
                */}
                <td className="relative py-3 whitespace-nowrap tabular-nums">
                  <button
                    type="button"
                    onClick={() => onOpen(item.id)}
                    aria-label={`${formatKstSeconds(item.collected_at)} ${SPECIES_LABEL[item.species]} 상세 보기`}
                    className="text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
                  >
                    {formatKstSeconds(item.collected_at)}
                  </button>
                  {isNew && (
                    <span className="ml-2 rounded-full border border-accent px-2 py-0.5 text-caption font-bold text-accent">
                      신규
                    </span>
                  )}
                </td>
                <td className="relative py-3">
                  {SPECIES_LABEL[item.species]}
                  <CellCover onClick={() => onOpen(item.id)} />
                </td>
                <td className="relative py-3 text-right tabular-nums">
                  {formatDepth(item.depth_m)}
                  <CellCover onClick={() => onOpen(item.id)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 칸 전체를 덮는 마우스·터치용 버튼. 같은 동작을 첫 칸 버튼이 키보드·스크린 리더에 주므로 Tab 순서와 접근성 트리에서 뺀다. */
function CellCover({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={onClick}
      className="absolute inset-0"
    />
  );
}
