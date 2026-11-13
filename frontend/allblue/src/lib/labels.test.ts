import { describe, expect, it } from "vitest";
import { rcLabel, ROBOT_CONNECTION_VIEW, SERVER_LINK_VIEW } from "./labels";

describe("rcLabel", () => {
  it("칩에 있는 명령은 칩 이름을 돌려준다", () => {
    // given
    // when
    // then
    expect(rcLabel("forward")).toBe("전진");
    expect(rcLabel("stop")).toBe("정지");
  });

  it("no_signal이면 RC 신호 없음을 돌려준다", () => {
    // given
    // when
    // then
    expect(rcLabel("no_signal")).toBe("RC 신호 없음");
  });
});

describe("ROBOT_CONNECTION_VIEW", () => {
  it("로봇 연결 상태마다 색과 글자를 함께 정한다", () => {
    // given
    // when
    // then
    expect(ROBOT_CONNECTION_VIEW).toEqual({
      normal: { tone: "ok", label: "정상" },
      delayed: { tone: "warn", label: "지연" },
      disconnected: { tone: "bad", label: "끊김" },
      unknown: { tone: "unknown", label: "알 수 없음" },
    });
  });
});

describe("SERVER_LINK_VIEW", () => {
  it("첫 이벤트 전에는 연결 중으로 표시한다", () => {
    // given
    // when
    // then
    expect(SERVER_LINK_VIEW.connecting).toEqual({
      tone: "unknown",
      label: "연결 중",
    });
  });
});
