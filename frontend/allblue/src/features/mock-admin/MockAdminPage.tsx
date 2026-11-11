import MockSimulationCard from "./MockSimulationCard";
import SignalMonitorCard from "./SignalMonitorCard";

/**
 * 시연용 목 데이터 화면(`/admin/mock`). 시연 중 로봇이 동작하지 않을 때 로봇 대신 데이터를 흘려 보낸다.
 * 사이드바 메뉴에는 두지 않고 주소로만 들어온다.
 */
export default function MockAdminPage() {
  return (
    <div className="grid gap-(--layout-gap)">
      <MockSimulationCard />
      <SignalMonitorCard />
    </div>
  );
}
