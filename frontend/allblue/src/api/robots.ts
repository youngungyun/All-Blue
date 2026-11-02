/**
 * RC 명령. 명세는 "문자열"이라고만 해서 값은 백엔드 `RcCommand` enum을 따른다.
 *
 * @see docs/communication_spec.md "4-2-1. state"
 */
export type RcCommand =
  | "forward"
  | "backward"
  | "left"
  | "right"
  | "up"
  | "down"
  | "stop"
  | "no_signal";

/** 로봇 자세 쿼터니언 */
export type Quaternion = { w: number; x: number; y: number; z: number };

/**
 * 로봇 상태 한 건. SSE `state` 이벤트와 리플레이 샘플이 같은 모양이다.
 *
 * @see docs/communication_spec.md "4-2-1. state", "3-11. 로봇 상태 리플레이"
 */
export type RobotState = {
  /** 로봇 측정 시각 (ISO 8601, KST 오프셋) */
  ts: string;
  /** 수심(m). 센서 이상이면 null */
  depth_m: number | null;
  /** 자세. 센서 이상이면 null */
  q: Quaternion | null;
  rc: RcCommand;
};
