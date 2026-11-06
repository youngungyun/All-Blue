import { useElapsedMs } from "../../hooks/useElapsedMs";
import { formatDurationTwoUnits } from "../../lib/format";

type LiveDurationProps = {
  /** 데이터를 받았을 때까지 이어진 시간(ms) */
  baseMs: number;
  /** 데이터를 받은 시각(ms) */
  receivedAtMs: number;
};

/** 진행 중인 상태의 지속 시간. 1초마다 이 글자만 다시 그린다. 같은 데이터를 보는 표시는 모두 같은 값을 보여 준다. */
export default function LiveDuration({
  baseMs,
  receivedAtMs,
}: LiveDurationProps) {
  return <>{formatDurationTwoUnits(useElapsedMs(baseMs, receivedAtMs))}</>;
}
