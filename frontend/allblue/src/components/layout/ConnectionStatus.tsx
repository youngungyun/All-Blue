import type { ReactNode } from "react";
import { useLatestConnection } from "../../api/connections";
import { ROBOT_CONNECTION_VIEW, SERVER_LINK_VIEW } from "../../lib/labels";
import type { StatusView } from "../../lib/labels";
import { SERVER_DELAYED_MS, SERVER_LOST_MS } from "../../realtime/stream";
import { useConnectionStore } from "../../stores/connectionStore";
import Spinner from "../Spinner";
import StatusBadge from "../StatusBadge";
import InfoTooltip from "../ui/InfoTooltip";

/** 툴팁의 상태별 조건 한 줄 */
type StatusCriterion = { view: StatusView; condition: string };

/** 로봇 연결 조건. 백엔드 `app.mqtt.connection`(지연 3초, 끊김 6초)과 같다. */
const ROBOT_CRITERIA: StatusCriterion[] = [
  { view: ROBOT_CONNECTION_VIEW.normal, condition: "3초 안에 신호를 받음" },
  { view: ROBOT_CONNECTION_VIEW.delayed, condition: "3초 넘게 신호가 없음" },
  {
    view: ROBOT_CONNECTION_VIEW.disconnected,
    condition: "6초 넘게 신호가 없음",
  },
  { view: ROBOT_CONNECTION_VIEW.unknown, condition: "상태를 확인할 수 없음" },
];

/** 서버 연결 조건. `realtime/stream.ts`의 감시 시간과 같다. */
const SERVER_CRITERIA: StatusCriterion[] = [
  { view: SERVER_LINK_VIEW.normal, condition: "실시간으로 받고 있음" },
  {
    view: SERVER_LINK_VIEW.delayed,
    condition: `${SERVER_DELAYED_MS / 1000}초 넘게 응답이 없음`,
  },
  {
    view: SERVER_LINK_VIEW.disconnected,
    condition: `${SERVER_LOST_MS / 1000}초 넘게 응답이 없음`,
  },
];

/**
 * 헤더의 로봇 연결 · 서버 연결 배지. 이름-값 쌍이라 `dl`로 둔다.
 * 첫 응답(로봇)·첫 이벤트(서버)를 기다리는 동안은 배지 대신 스피너를 돌린다.
 * 로봇 연결은 요청이 실패하면 "알 수 없음"으로 둔다. 헤더가 좁아 오류 문구 대신 배지로만 보여 준다.
 * 끊김 알림은 `ServerAlertBanner`가 `alert`로 하므로 배지에는 live region을 두지 않는다.
 */
export default function ConnectionStatus() {
  const latest = useLatestConnection();
  const robot = latest.data?.state ?? "unknown";
  const server = useConnectionStore((state) => state.server);

  return (
    <dl className="grid min-w-0 flex-1 grid-cols-2 gap-2 tablet:flex tablet:flex-none tablet:items-center">
      <StatusItem
        label="로봇 연결"
        tooltipLabel="로봇 연결 상태 설명"
        criteria={ROBOT_CRITERIA}
      >
        {latest.isPending ? (
          <Spinner label="확인 중" className="size-4" />
        ) : (
          <StatusBadge
            {...ROBOT_CONNECTION_VIEW[robot]}
            beating={robot === "normal"}
          />
        )}
      </StatusItem>
      <StatusItem
        label="서버 연결"
        tooltipLabel="서버 연결 상태 설명"
        criteria={SERVER_CRITERIA}
      >
        {server === "connecting" ? (
          <Spinner label="연결 중" className="size-4" />
        ) : (
          <StatusBadge
            {...SERVER_LINK_VIEW[server]}
            beating={server === "normal"}
          />
        )}
      </StatusItem>
    </dl>
  );
}

type StatusItemProps = {
  /** 이름. 예: `"로봇 연결"` */
  label: string;
  /** 물음표 툴팁 버튼의 접근성 이름 */
  tooltipLabel: string;
  /** 툴팁에 보여 줄 상태별 조건 */
  criteria: StatusCriterion[];
  /** 값. 상태 배지나 스피너 */
  children: ReactNode;
};

/** 헤더의 연결 상태 한 칸. 이름, 상태별 조건 툴팁, 값(배지·스피너)을 한 줄에 둔다. */
function StatusItem({
  label,
  tooltipLabel,
  criteria,
  children,
}: StatusItemProps) {
  return (
    <div className="flex min-h-(--layout-control-height) min-w-0 items-center justify-between gap-1.5 rounded-control border border-border px-2 py-1 tablet:justify-start tablet:gap-2 tablet:px-3">
      <dt className="flex items-center gap-1 text-label whitespace-nowrap text-fg-muted">
        {label}
        <InfoTooltip label={tooltipLabel}>
          <CriteriaList criteria={criteria} />
        </InfoTooltip>
      </dt>
      <dd className="flex items-center">{children}</dd>
    </div>
  );
}

/** 툴팁 안의 상태별 조건 목록 */
function CriteriaList({ criteria }: { criteria: StatusCriterion[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {criteria.map(({ view, condition }) => (
        <li key={view.label} className="flex items-center gap-2">
          <StatusBadge {...view} />
          <span>{condition}</span>
        </li>
      ))}
    </ul>
  );
}
