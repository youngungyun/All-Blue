import { describe, expect, it } from "vitest";
import {
  laneSampleTimes,
  prunePulses,
  pulseDuration,
  pulseHeight,
  signalHeight,
} from "./signalTrace";
import type { SignalPulse } from "./signalTrace";

describe("pulseHeight", () => {
  it("시작 전과 끝난 뒤에는 기준선(0)이다", () => {
    expect(pulseHeight("collection", -10)).toBe(0);
    expect(pulseHeight("collection", 0)).toBe(0);
    expect(pulseHeight("collection", 360)).toBe(0);
    expect(pulseHeight("state", 1_000)).toBe(0);
  });

  it("수거 파동은 60ms에 가장 높이 솟는다", () => {
    expect(pulseHeight("collection", 60)).toBeCloseTo(1);
    expect(pulseHeight("collection", 45)).toBeCloseTo(0.425);
  });

  it("heartbeat 파동은 50ms에 솟는 짧은 박동이다", () => {
    expect(pulseHeight("heartbeat", 50)).toBeCloseTo(0.9);
    expect(pulseHeight("heartbeat", 25)).toBeCloseTo(-0.2);
  });

  it("상태 파동은 80ms에 가장 높은 둥근 박동이다", () => {
    expect(pulseHeight("state", 80)).toBeCloseTo(0.5);
  });

  it("연결 파동은 줄에 높이를 주지 않는다", () => {
    expect(pulseHeight("connection", 50)).toBe(0);
  });
});

describe("pulseDuration", () => {
  it("모양의 마지막 꼭짓점까지가 길이다", () => {
    expect(pulseDuration("heartbeat")).toBe(110);
    expect(pulseDuration("state")).toBe(160);
    expect(pulseDuration("collection")).toBe(360);
    expect(pulseDuration("connection")).toBe(100);
  });
});

describe("signalHeight", () => {
  it("파동이 없으면 0이다", () => {
    expect(signalHeight([], "state", 1_000)).toBe(0);
  });

  it("줄마다 같은 종류의 파동만 더한다", () => {
    // given
    const pulses: SignalPulse[] = [
      { kind: "collection", at: 1_000 },
      { kind: "state", at: 980 },
      { kind: "state", at: 1_020 },
      { kind: "heartbeat", at: 1_010 },
    ];

    // when & then
    // 상태 두 파동: 80ms(0.5) + 40ms(0.3)
    expect(signalHeight(pulses, "state", 1_060)).toBeCloseTo(0.8);
    expect(signalHeight(pulses, "collection", 1_060)).toBeCloseTo(1);
    expect(signalHeight(pulses, "heartbeat", 1_060)).toBeCloseTo(0.9);
  });
});

describe("prunePulses", () => {
  it("12초 창보다 먼저 끝난 파동만 버린다", () => {
    // given
    const pulses: SignalPulse[] = [
      { kind: "state", at: 0 },
      { kind: "collection", at: 7_700 },
      { kind: "heartbeat", at: 19_000 },
    ];

    // when
    const kept = prunePulses(pulses, 20_000);

    // then
    expect(kept.map((pulse) => pulse.at)).toEqual([7_700, 19_000]);
  });
});

describe("laneSampleTimes", () => {
  it("일정 간격의 시각에 그 줄 파동의 꼭짓점 시각을 더해 정렬한다", () => {
    // given
    const pulses: SignalPulse[] = [
      { kind: "heartbeat", at: 100 },
      { kind: "state", at: 120 },
    ];

    // when
    const times = laneSampleTimes(pulses, "heartbeat", 0, 300, 100);

    // then
    expect(times).toEqual([0, 100, 125, 150, 175, 200, 210, 300]);
  });
});
