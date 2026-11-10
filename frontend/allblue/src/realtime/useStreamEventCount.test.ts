import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Species } from "../api/collections";
import { emitStreamNotice } from "./streamNotices";
import type { StreamNotice } from "./streamNotices";
import { useStreamEventCount } from "./useStreamEventCount";

function collection(species: Species): StreamNotice {
  return {
    type: "collection",
    event: {
      id: 1,
      event_id: "e1",
      collected_at: "2026-10-19T10:32:20.000+09:00",
      species,
      depth_m: null,
    },
  };
}

const connection: StreamNotice = {
  type: "connection",
  event: { state: "normal", changed_at: "2026-10-19T10:32:20.000+09:00" },
};

describe("useStreamEventCount", () => {
  it("처음에는 0이고, 고른 이벤트가 올 때마다 하나씩 센다", () => {
    // given
    const { result } = renderHook(() =>
      useStreamEventCount((notice) => notice.type === "collection"),
    );
    const initial = result.current;

    // when
    act(() => {
      emitStreamNotice(collection("starfish"));
      emitStreamNotice(connection);
      emitStreamNotice(collection("sea_urchin"));
    });

    // then
    expect(initial).toBe(0);
    expect(result.current).toBe(2);
  });

  it("바뀐 조건은 다음 이벤트부터 쓴다", () => {
    // given
    const { result, rerender } = renderHook(
      ({ species }) =>
        useStreamEventCount(
          (notice) =>
            notice.type === "collection" && notice.event.species === species,
        ),
      { initialProps: { species: "starfish" as Species } },
    );

    // when
    rerender({ species: "sea_urchin" });
    act(() => {
      emitStreamNotice(collection("starfish"));
      emitStreamNotice(collection("sea_urchin"));
    });

    // then
    expect(result.current).toBe(1);
  });

  it("화면에서 사라지면 더 듣지 않는다", () => {
    // given
    let calls = 0;
    const { unmount } = renderHook(() =>
      useStreamEventCount(() => {
        calls += 1;
        return true;
      }),
    );

    // when
    unmount();
    emitStreamNotice(connection);

    // then
    expect(calls).toBe(0);
  });
});
