import type { Species } from "../api/collections";
import type { ConnectionState } from "../api/connections";
import type { ServerLink } from "../stores/connectionStore";

/** 상태 배지 색. `index.css`의 `ok`·`warn`·`bad`·`unknown` 토큰과 같다. */
export type StatusTone = "ok" | "warn" | "bad" | "unknown";

/** 배지에 그릴 색과 글자. 색만으로 구분하지 않도록 글자를 항상 함께 쓴다. */
export type StatusView = { tone: StatusTone; label: string };

/** 종 표시 이름 */
export const SPECIES_LABEL: Record<Species, string> = {
  starfish: "불가사리",
  sea_urchin: "성게",
};

/** 로봇 연결 상태 → 배지 */
export const ROBOT_CONNECTION_VIEW: Record<ConnectionState, StatusView> = {
  normal: { tone: "ok", label: "정상" },
  delayed: { tone: "warn", label: "지연" },
  disconnected: { tone: "bad", label: "끊김" },
  unknown: { tone: "unknown", label: "알 수 없음" },
};

/** 서버 연결 상태 → 배지 */
export const SERVER_LINK_VIEW: Record<ServerLink, StatusView> = {
  connecting: { tone: "unknown", label: "연결 중" },
  normal: { tone: "ok", label: "정상" },
  delayed: { tone: "warn", label: "지연" },
  disconnected: { tone: "bad", label: "끊김" },
};
