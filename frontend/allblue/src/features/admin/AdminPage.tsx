import ConnectionSummaryCard from "./ConnectionSummaryCard";
import ConnectionTimelineCard from "./ConnectionTimelineCard";
import RobotReplayCard from "./RobotReplayCard";

/**
 * 관리자 화면. Figma 관리자(67:2484 데스크톱)
 *
 * 위에서부터 연결 상태 요약, 연결 상태 타임라인과 변경 이력, 로봇 이동 리플레이.
 */
export default function AdminPage() {
  return (
    <div className="grid gap-(--layout-gap)">
      <ConnectionSummaryCard />
      <ConnectionTimelineCard />
      <RobotReplayCard />
    </div>
  );
}
