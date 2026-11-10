import { useMemo } from "react";
import type { Collection } from "../../api/collections";
import { cn } from "../../lib/cn";
import { formatDepth } from "../../lib/format";
import { SPECIES_LABEL } from "../../lib/labels";
import { formatKstSeconds } from "../../lib/time";
import { useNotificationStore } from "../../stores/notificationStore";

type CollectionRecordsTableProps = {
  /** 한 페이지의 수거 기록 */
  items: Collection[];
  /** 줄을 누르면 그 기록의 id로 부른다. */
  onOpen: (id: number) => void;
};

/**
 * 수거 기록 한 페이지의 표. 줄 어디를 눌러도 그 기록의 상세가 열린다.
 * 헤더 알림에서 아직 확인하지 않은 기록에는 "신규"를 붙이고 줄을 강조한다.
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
                  // 줄 전체를 덮는 상세 버튼(::after)의 기준이 된다.
                  "relative border-b border-border transition-colors duration-150 hover:bg-surface-muted active:bg-border",
                  // 아직 확인하지 않은 새 수거는 줄 전체를 강조색으로 칠한다.
                  isNew && "bg-accent-subtle",
                )}
              >
                <td className="py-3 whitespace-nowrap tabular-nums">
                  {/*
                    키보드·스크린 리더용 버튼. ::after를 줄 전체에 펼쳐 줄 어디를 눌러도 이 버튼이 눌린다.
                    포커스 표시도 글자가 아니라 줄 전체에 그린다.
                  */}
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
                <td className="py-3">{SPECIES_LABEL[item.species]}</td>
                <td className="py-3 text-right tabular-nums">
                  {formatDepth(item.depth_m)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
