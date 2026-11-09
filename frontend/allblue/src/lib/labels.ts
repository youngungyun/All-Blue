import type { Species } from "../api/collections";
import type { ConnectionState } from "../api/connections";
import type { RcCommand } from "../api/robots";
import type { CameraType, VideoStatus } from "../realtime/whep";
import type { ServerLink } from "../stores/connectionStore";

/** 상태 배지 색. `index.css`의 `ok`·`warn`·`bad`·`unknown` 토큰과 같다. */
export type StatusTone = "ok" | "warn" | "bad" | "unknown";

/** 상태 색 → 점·막대 배경 클래스. 배지 점과 연결 상태 타임라인 막대가 같은 색을 쓴다. */
export const TONE_DOT_CLASS: Record<StatusTone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  bad: "bg-bad",
  unknown: "bg-unknown",
};

/** 배지에 그릴 색과 글자. 색만으로 구분하지 않도록 글자를 항상 함께 쓴다. */
export type StatusView = { tone: StatusTone; label: string };

/** 종 표시 이름 */
export const SPECIES_LABEL: Record<Species, string> = {
  starfish: "불가사리",
  sea_urchin: "성게",
};

/** 카메라 표시 이름 */
export const CAMERA_LABEL: Record<CameraType, string> = {
  front: "전방",
  bottom: "하단",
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

/** RC 명령 칩 순서와 이름. `no_signal`은 칩이 아니라 "RC 신호 없음" 문구로 보여 준다. */
export const RC_COMMAND_CHIPS: { command: RcCommand; label: string }[] = [
  { command: "stop", label: "정지" },
  { command: "forward", label: "전진" },
  { command: "backward", label: "후진" },
  { command: "left", label: "좌회전" },
  { command: "right", label: "우회전" },
  { command: "up", label: "상승" },
  { command: "down", label: "하강" },
];

/**
 * RC 명령의 표시 이름.
 *
 * @returns 칩에 없는 명령(`no_signal`)이면 `"RC 신호 없음"`
 */
export function rcLabel(command: RcCommand): string {
  return (
    RC_COMMAND_CHIPS.find((chip) => chip.command === command)?.label ??
    "RC 신호 없음"
  );
}

/** 카메라 영상 상태 → 배지. Figma 상태 정의(2:2)의 "영상 스트리밍" */
export const VIDEO_STATUS_VIEW: Record<VideoStatus, StatusView> = {
  connecting: { tone: "unknown", label: "연결 중" },
  live: { tone: "ok", label: "정상" },
  stalled: { tone: "warn", label: "영상 정지" },
  failed: { tone: "bad", label: "끊김" },
  unsupported: { tone: "unknown", label: "재생 불가" },
};
