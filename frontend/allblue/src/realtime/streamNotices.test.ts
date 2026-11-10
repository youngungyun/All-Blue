import { afterEach, describe, expect, it, vi } from "vitest";
import { emitStreamNotice, subscribeStreamNotice } from "./streamNotices";
import type { StreamNotice } from "./streamNotices";

const notice: StreamNotice = {
  type: "connection",
  event: { state: "normal", changed_at: "2026-10-19T10:32:20.000+09:00" },
};

describe("emitStreamNotice", () => {
  const unsubscribes: (() => void)[] = [];

  afterEach(() => {
    unsubscribes.splice(0).forEach((unsubscribe) => unsubscribe());
    vi.restoreAllMocks();
  });

  it("리스너 하나가 오류를 내도 다른 리스너에 알리고 호출한 쪽으로 오류를 던지지 않는다", () => {
    // given
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const received: StreamNotice[] = [];
    unsubscribes.push(
      subscribeStreamNotice(() => {
        throw new Error("화면 오류");
      }),
      subscribeStreamNotice((value) => received.push(value)),
    );

    // when
    const emit = () => emitStreamNotice(notice);

    // then
    expect(emit).not.toThrow();
    expect(received).toEqual([notice]);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it("구독을 풀면 더 알리지 않는다", () => {
    // given
    const received: StreamNotice[] = [];
    const unsubscribe = subscribeStreamNotice((value) => received.push(value));

    // when
    unsubscribe();
    emitStreamNotice(notice);

    // then
    expect(received).toEqual([]);
  });
});
