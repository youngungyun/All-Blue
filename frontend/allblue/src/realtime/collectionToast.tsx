import { Link } from "react-router";
import { toast } from "sonner";
import { formatKstTime } from "../lib/time";
import {
  collectionRecordPath,
  useNotificationStore,
} from "../stores/notificationStore";
import type { CollectionEvent } from "./events";

/**
 * 새 수거 알림을 띄운다. 시야를 덜 가리도록 문구는 짧게, 수거 시각만 함께 보여 준다.
 *
 * 같은 수거 기록(id)이 두 번 와도 알림은 하나만 남는다.
 * "기록 보기"는 `Link`라서 새로고침 없이 그 수거 기록으로 간다(`AppToaster`가 라우터 안에 있다).
 * 누르면 헤더 알림 목록에서도 확인한 것으로 바뀐다.
 */
export function showCollectionToast(event: CollectionEvent) {
  toast("새로운 수거가 발생했습니다", {
    id: `collection-${event.id}`,
    description: formatKstTime(event.collected_at),
    action: (
      <Link
        to={collectionRecordPath(event.id)}
        onClick={() => useNotificationStore.getState().markRead(event.id)}
        className="grid h-8 shrink-0 place-items-center rounded-control border border-white/60 px-3 text-label font-bold text-white transition-colors duration-150 hover:bg-white/10"
      >
        기록 보기
      </Link>
    ),
  });
}
