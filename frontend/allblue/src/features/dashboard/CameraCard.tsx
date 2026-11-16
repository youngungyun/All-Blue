import Card from "../../components/Card";
import type { PeerConnectionLike } from "../../realtime/whep";
import CameraStage from "./CameraStage";

type CameraCardProps = {
  className?: string;
  /** 테스트에서 가짜 WebRTC 연결을 넘긴다. 두 카메라가 같이 쓴다. */
  createPeerConnection?: () => PeerConnectionLike | null;
};

/**
 * 로봇 카메라 실시간 영상 카드. Figma 메인 "카메라 실시간 스트리밍"(67:356)
 *
 * 전방·하단 카메라를 고르는 버튼 없이 한 카드 안에 전방 영상, 하단 영상 순서로 위아래에 이어 둔다.
 * 두 영상은 각자 연결·재연결하고, 재생·정지와 전체화면도 영상마다 따로 한다(`CameraStage`).
 */
export default function CameraCard({
  className,
  createPeerConnection,
}: CameraCardProps) {
  return (
    <Card title="카메라 실시간 스트리밍" className={className}>
      <div className="flex flex-col gap-3">
        <CameraStage
          camera="front"
          createPeerConnection={createPeerConnection}
        />
        <CameraStage
          camera="bottom"
          createPeerConnection={createPeerConnection}
        />
      </div>
    </Card>
  );
}
