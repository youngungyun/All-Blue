import { describe, expect, it } from "vitest";
import {
  REPLAY_GAP_MS,
  liveSampleIndexAt,
  replayGaps,
  sampleIndexAt,
} from "./replay";

describe("sampleIndexAt", () => {
  it("재생 시각 이하인 마지막 샘플을 찾는다", () => {
    // given
    const times = [100, 200, 300];

    // when
    const indexes = [50, 100, 199, 200, 250, 300, 999].map((time) =>
      sampleIndexAt(times, time),
    );

    // then
    expect(indexes).toEqual([0, 0, 0, 1, 1, 2, 2]);
  });

  it("샘플이 없으면 -1이다", () => {
    // given
    // when
    // then
    expect(sampleIndexAt([], 100)).toBe(-1);
  });
});

describe("liveSampleIndexAt", () => {
  it("마지막 샘플에서 3초까지는 그 샘플을 보여 준다", () => {
    // given
    const times = [1_000, 1_500, 10_000];

    // when
    const indexes = [1_000, 1_500, 1_500 + REPLAY_GAP_MS, 10_000].map((time) =>
      liveSampleIndexAt(times, time),
    );

    // then
    expect(REPLAY_GAP_MS).toBe(3_000);
    expect(indexes).toEqual([0, 1, 1, 2]);
  });

  it("마지막 샘플에서 3초를 넘으면 데이터가 없는 시각이라 -1이다", () => {
    // given
    const times = [1_000, 1_500, 10_000];

    // when
    const indexes = [
      1_500 + REPLAY_GAP_MS + 1,
      9_999,
      10_000 + REPLAY_GAP_MS + 1,
    ].map((time) => liveSampleIndexAt(times, time));

    // then
    expect(indexes).toEqual([-1, -1, -1]);
  });

  it("샘플이 없으면 -1이다", () => {
    // given
    // when
    // then
    expect(liveSampleIndexAt([], 100)).toBe(-1);
  });
});

describe("replayGaps", () => {
  it("샘플 간격이 3초를 넘는 곳만 직전 샘플 + 3초부터 다음 샘플까지를 빈 구간으로 모은다", () => {
    // given
    const times = [0, 500, 3_500, 10_000, 10_500, 20_000];

    // when
    const gaps = replayGaps(times);

    // then
    expect(gaps).toEqual([
      { start: 3_500 + REPLAY_GAP_MS, end: 10_000 },
      { start: 10_500 + REPLAY_GAP_MS, end: 20_000 },
    ]);
  });

  it("빈 구간의 시각은 liveSampleIndexAt도 데이터 없음(-1)으로 본다", () => {
    // given
    const times = [0, 10_000];
    const [gap] = replayGaps(times);

    // when
    const before = liveSampleIndexAt(times, gap?.start ?? NaN);
    const inside = liveSampleIndexAt(times, (gap?.start ?? NaN) + 1);
    const after = liveSampleIndexAt(times, gap?.end ?? NaN);

    // then
    expect([before, inside, after]).toEqual([0, -1, 1]);
  });

  it("샘플이 한 개 이하면 빈 구간이 없다", () => {
    // given
    // when
    // then
    expect(replayGaps([])).toEqual([]);
    expect(replayGaps([1_000])).toEqual([]);
  });
});
