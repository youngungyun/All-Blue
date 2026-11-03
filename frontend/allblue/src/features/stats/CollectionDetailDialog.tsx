import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useCollectionDetail } from "../../api/collections";
import type { CollectionDetail } from "../../api/collections";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import { formatDepth } from "../../lib/format";
import { SPECIES_LABEL } from "../../lib/labels";
import { formatKstSeconds } from "../../lib/time";

type CollectionDetailDialogProps = {
  /** 열 기록의 id. null이면 닫혀 있다. */
  id: number | null;
  onClose: () => void;
};

/**
 * 수거 기록 상세와 수거 당시 이미지. Figma "상태 · 수거 이미지 모달"(67:9030)
 * id는 URL(`collection`)에서 와서, 알림을 눌러 들어와도 바로 열린다.
 */
export default function CollectionDetailDialog({
  id,
  onClose,
}: CollectionDetailDialogProps) {
  const detail = useCollectionDetail(id);

  return (
    <Dialog.Root
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-(--layout-modal-width) max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-modal border border-border bg-surface p-5 shadow-popover data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
        >
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="text-title font-bold text-fg">
              수거 당시 이미지
            </Dialog.Title>
            <Dialog.Close
              aria-label="닫기"
              className="grid size-8 place-items-center rounded-control text-fg-muted transition-colors duration-150 hover:bg-surface-muted"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          {detail.isPending ? (
            <LoadingState
              skeleton={
                <div className="flex flex-col gap-4">
                  <Skeleton className="aspect-video rounded-card" />
                  {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton key={index} className="h-5" />
                  ))}
                </div>
              }
            />
          ) : detail.isError ? (
            <ErrorState
              error={detail.error}
              onRetry={() => void detail.refetch()}
              retrying={detail.isFetching}
            />
          ) : (
            <DetailBody detail={detail.data} />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DetailBody({ detail }: { detail: CollectionDetail }) {
  const species = SPECIES_LABEL[detail.species];
  const collectedAt = formatKstSeconds(detail.collected_at);

  return (
    <>
      <div className="grid aspect-video place-items-center overflow-hidden rounded-card bg-media">
        {detail.image_url ? (
          <img
            src={detail.image_url}
            alt={`${collectedAt}에 수거한 ${species}`}
            className="size-full object-contain"
          />
        ) : (
          <p className="text-body text-fg-muted">이미지가 아직 없습니다.</p>
        )}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body">
        <dt className="text-fg-muted">수거 시각</dt>
        <dd className="tabular-nums">{collectedAt}</dd>
        <dt className="text-fg-muted">서버 수신</dt>
        <dd className="tabular-nums">{formatKstSeconds(detail.received_at)}</dd>
        <dt className="text-fg-muted">종류</dt>
        <dd>{species}</dd>
        <dt className="text-fg-muted">수심</dt>
        <dd className="tabular-nums">{formatDepth(detail.depth_m)}</dd>
      </dl>
    </>
  );
}
