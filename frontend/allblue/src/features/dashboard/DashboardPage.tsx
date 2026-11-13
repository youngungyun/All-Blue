import CameraCard from "./CameraCard";
import CollectionSummaryCard from "./CollectionSummaryCard";
import RobotStateCard from "./RobotStateCard";

/**
 * 메인 화면. Figma 메인(67:356 데스크톱, 68:434 태블릿, 68:7591 모바일)
 *
 * 문서 순서는 좁은 화면 순서(카메라 → 로봇 상태 → 수거 요약)이고,
 * 데스크톱에서는 카메라 아래에 로봇 상태(왼쪽 420px)와 수거 요약(나머지)을 나란히 둔다.
 */
export default function DashboardPage() {
  return (
    <div className="grid gap-(--layout-gap) desktop:grid-cols-[26.25rem_minmax(0,1fr)]">
      <CameraCard className="desktop:col-span-2" />
      <RobotStateCard className="desktop:col-start-1 desktop:row-start-2" />
      <CollectionSummaryCard className="desktop:col-start-2 desktop:row-start-2" />
    </div>
  );
}
