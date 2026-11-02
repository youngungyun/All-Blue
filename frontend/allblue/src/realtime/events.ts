import type { Species } from "../api/collections";
import { toConnectionState } from "../api/connections";
import type { ConnectionState } from "../api/connections";
import type { Quaternion, RcCommand, RobotState } from "../api/robots";

/** SSE 이벤트 이름 */
export type StreamEventName = "state" | "connection" | "collection" | "ping";

/** @see docs/communication_spec.md "4-2-2. connection" */
export type ConnectionEvent = {
  state: ConnectionState;
  /** 상태가 바뀐 시각 (ISO 8601, KST 오프셋) */
  changed_at: string;
};

/** @see docs/communication_spec.md "4-2-3. collection" */
export type CollectionEvent = {
  id: number;
  event_id: string;
  /** 수거 시각 (ISO 8601, KST 오프셋) */
  collected_at: string;
  species: Species;
  /** 수거 수심(m). 센서 이상이면 null */
  depth_m: number | null;
};

/** @see docs/communication_spec.md "4-2-4. ping" */
export type PingEvent = {
  /** 서버 시각 (ISO 8601, KST 오프셋) */
  server_time: string;
};

const RC_COMMANDS: readonly RcCommand[] = [
  "forward",
  "backward",
  "left",
  "right",
  "up",
  "down",
  "stop",
  "no_signal",
];
const SPECIES: readonly Species[] = ["starfish", "sea_urchin"];

/**
 * `state` 이벤트 본문을 검증한다.
 *
 * @returns 명세와 다르면 `null`
 */
export function parseStateEvent(data: unknown): RobotState | null {
  if (!isRecord(data)) {
    return null;
  }
  const { ts, depth_m, q } = data;
  const rc = RC_COMMANDS.find((command) => command === data.rc);
  if (
    !isTime(ts) ||
    !isNumberOrNull(depth_m) ||
    !(q === null || isQuaternion(q)) ||
    rc === undefined
  ) {
    return null;
  }
  return { ts, depth_m, q, rc };
}

/**
 * `connection` 이벤트 본문을 검증한다.
 *
 * @returns 명세와 다르면 `null`
 */
export function parseConnectionEvent(data: unknown): ConnectionEvent | null {
  if (!isRecord(data)) {
    return null;
  }
  const state = toConnectionState(data.state);
  const { changed_at } = data;
  if (state === null || !isTime(changed_at)) {
    return null;
  }
  return { state, changed_at };
}

/**
 * `collection` 이벤트 본문을 검증한다.
 *
 * @returns 명세와 다르면 `null`
 */
export function parseCollectionEvent(data: unknown): CollectionEvent | null {
  if (!isRecord(data)) {
    return null;
  }
  const { id, event_id, collected_at, depth_m } = data;
  const species = SPECIES.find((value) => value === data.species);
  if (
    typeof id !== "number" ||
    !Number.isInteger(id) ||
    typeof event_id !== "string" ||
    !isTime(collected_at) ||
    species === undefined ||
    !isNumberOrNull(depth_m)
  ) {
    return null;
  }
  return { id, event_id, collected_at, species, depth_m };
}

/**
 * `ping` 이벤트 본문을 검증한다.
 *
 * @returns 명세와 다르면 `null`
 */
export function parsePingEvent(data: unknown): PingEvent | null {
  if (!isRecord(data) || !isTime(data.server_time)) {
    return null;
  }
  return { server_time: data.server_time };
}

/**
 * SSE `data` 문자열을 JSON으로 읽는다.
 *
 * @returns JSON이 아니면 `undefined` (검증 함수가 `null`로 바꾼다)
 */
export function readEventData(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumberOrNull(value: unknown): value is number | null {
  return (
    value === null || (typeof value === "number" && Number.isFinite(value))
  );
}

/** ISO 8601 시각 문자열인지 확인한다. */
function isTime(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isQuaternion(value: unknown): value is Quaternion {
  return (
    isRecord(value) &&
    ["w", "x", "y", "z"].every((key) => {
      const component = value[key];
      return typeof component === "number" && Number.isFinite(component);
    })
  );
}
