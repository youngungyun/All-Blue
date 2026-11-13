import type { UseQueryResult } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useCollectionDetail } from "../../api/collections";
import type { CollectionDetail } from "../../api/collections";
import QueryBoundary from "../../components/QueryBoundary";
import Skeleton from "../../components/Skeleton";
import SkeletonRows from "../../components/SkeletonRows";
import { formatDepth } from "../../lib/format";
import { CAMERA_LABEL, SPECIES_LABEL } from "../../lib/labels";
import type { CameraType } from "../../realtime/whep";
import { formatKstSeconds } from "../../lib/time";
import CollectionImage from "./CollectionImage";
import { useCollectionParam } from "./useStatsFilters";

/**
 * 수거 기록 상세와 수거 당시 이미지. Figma "상태 · 수거 이미지 모달"(67:9030)
 * id는 URL(`collection`)에서 와서, 알림을 눌러 들어와도 바로 열린다. 값이 없으면 닫혀 있다.
 */
export default function CollectionDetailDialog() {
  const [{ collection: id }, setCollection] = useCollectionParam();
  const onClose = () => void setCollection({ collection: null });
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
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-(--layout-modal-width) max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-modal border border-border bg-surface p-5 shadow-popover data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in">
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
          {/* 스크린 리더가 대화상자를 열 때 어떤 기록인지 함께 읽도록 한다. 화면에는 보이지 않는다. */}
          <Dialog.Description className="sr-only">
            {describeDetail(detail)}
          </Dialog.Description>
          <QueryBoundary
            query={detail}
            skeleton={
              <div className="flex flex-col gap-4">
                <Skeleton className="aspect-video rounded-card" />
                <Skeleton className="aspect-video rounded-card" />
                <SkeletonRows count={4} className="h-5" />
              </div>
            }
          >
            {(data) => <DetailBody detail={data} />}
          </QueryBoundary>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** 대화상자의 보이지 않는 설명. 기록을 받기 전·실패·성공에 맞게 바뀐다. */
function describeDetail(detail: UseQueryResult<CollectionDetail, Error>) {
  if (detail.data) {
    return `${formatKstSeconds(detail.data.collected_at)}에 수거한 ${SPECIES_LABEL[detail.data.species]}의 수거 기록과 당시 이미지입니다.`;
  }
  return detail.isError
    ? "수거 기록을 불러오지 못했습니다."
    : "수거 기록을 불러오는 중입니다.";
}

type CameraImageProps = {
  camera: CameraType;
  /** 이미지 주소. 이 카메라 이미지가 아직 없으면 null */
  url: string | null;
  /** 수거 시각 표시 문자열(KST). 이미지 대체 텍스트에 쓴다. */
  collectedAt: string;
  /** 종 표시 이름. 이미지 대체 텍스트에 쓴다. */
  species: string;
};

/**
 * 한 카메라의 수거 당시 이미지와 이름표. 이미지가 아직 없으면 그 칸만 안내 문구를 보여 준다.
 * 두 카메라 이미지는 따로 도착하므로 한쪽만 있어도 다른 쪽은 정상으로 보인다.
 */
function CameraImage({ camera, url, collectedAt, species }: CameraImageProps) {
  const label = `${CAMERA_LABEL[camera]} 카메라`;

  return (
    <figure className="flex flex-col gap-1.5">
      <figcaption className="text-label font-bold text-fg">{label}</figcaption>
      <div className="relative grid aspect-video place-items-center overflow-hidden rounded-card bg-media">
        {url ? (
          <CollectionImage
            key={url}
            src={url}
            alt={`${collectedAt}에 수거한 ${species} (${label})`}
          />
        ) : (
          <p className="text-body text-fg-muted">이미지가 아직 없습니다.</p>
        )}
      </div>
    </figure>
  );
}

function DetailBody({ detail }: { detail: CollectionDetail }) {
  const species = SPECIES_LABEL[detail.species];
  const collectedAt = formatKstSeconds(detail.collected_at);

  return (
    <>
      <div className="flex flex-col gap-3">
        <CameraImage
          camera="front"
          url={detail.front_image_url}
          collectedAt={collectedAt}
          species={species}
        />
        <CameraImage
          camera="bottom"
          url={detail.bottom_image_url}
          collectedAt={collectedAt}
          species={species}
        />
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
