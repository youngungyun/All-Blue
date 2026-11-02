import { Bell } from "lucide-react";
import { Popover } from "radix-ui";
import { Link } from "react-router";
import { cn } from "../../lib/cn";
import { SPECIES_LABEL } from "../../lib/labels";
import { formatKstTime } from "../../lib/time";
import {
  collectionRecordPath,
  selectUnreadCount,
  useNotificationStore,
} from "../../stores/notificationStore";

/**
 * 헤더의 알림 버튼. 벨 아이콘에 아직 확인하지 않은 새 수거 수를 붙이고, 누르면 알림 목록을 연다.
 *
 * - 알림을 누르면 그 수거 기록으로 가고 확인한 것으로 바뀐다(읽지 않은 수에서 빠짐).
 * - 확인하지 않은 알림은 강조색 배경과 점, 확인한 알림은 흐린 글자로 구분한다.
 * - "전부 확인"은 모든 알림을 확인한 것으로 바꾼다.
 */
export default function NotificationBell() {
  const items = useNotificationStore((state) => state.items);
  const unread = useNotificationStore(selectUnreadCount);
  const markRead = useNotificationStore((state) => state.markRead);
  const markAllRead = useNotificationStore((state) => state.markAllRead);

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={
          unread > 0 ? `알림, 확인하지 않은 알림 ${unread}개` : "알림"
        }
        className="relative grid size-(--layout-control-height) shrink-0 place-items-center rounded-control border border-border text-fg-muted transition-colors duration-150 hover:text-fg"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-caption font-bold text-white tabular-nums"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className="z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col rounded-popover border border-border bg-surface shadow-popover data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-title font-bold text-fg">알림</h2>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unread === 0}
              className="rounded-control px-2 py-1 text-label font-bold text-accent transition-colors duration-150 hover:bg-accent-subtle disabled:text-fg-disabled disabled:hover:bg-transparent"
            >
              전부 확인
            </button>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-body text-fg-muted">
              새 알림이 없습니다.
            </p>
          ) : (
            <ul
              aria-label="알림 목록"
              className="max-h-96 overflow-y-auto py-1"
            >
              {items.map((item) => (
                <li key={item.id}>
                  <Popover.Close asChild>
                    <Link
                      to={collectionRecordPath(item.id)}
                      onClick={() => markRead(item.id)}
                      className={cn(
                        "flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-muted",
                        !item.read && "bg-accent-subtle",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          item.read ? "bg-transparent" : "bg-accent",
                        )}
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span
                          className={cn(
                            "text-body",
                            item.read ? "text-fg-muted" : "font-bold text-fg",
                          )}
                        >
                          새로운 수거 · {SPECIES_LABEL[item.species]}
                          {!item.read && (
                            <span className="sr-only"> (확인 안 함)</span>
                          )}
                        </span>
                        <time
                          dateTime={item.collectedAt}
                          className="text-label text-fg-muted tabular-nums"
                        >
                          {formatKstTime(item.collectedAt)}
                        </time>
                      </span>
                    </Link>
                  </Popover.Close>
                </li>
              ))}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
