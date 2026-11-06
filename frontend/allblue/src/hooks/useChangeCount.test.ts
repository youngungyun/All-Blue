import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { increased, useChangeCount } from "./useChangeCount";

describe("useChangeCount", () => {
  it("처음 값을 받을 때는 세지 않는다", () => {
    // given
    const { result, rerender } = renderHook(
      ({ value }) => useChangeCount(value),
      { initialProps: { value: undefined as number | undefined } },
    );

    // when
    rerender({ value: 10 });

    // then
    expect(result.current).toBe(0);
  });

  it("값이 바뀔 때마다 세고, 그대로면 세지 않는다", () => {
    // given
    const { result, rerender } = renderHook(
      ({ value }) => useChangeCount(value),
      { initialProps: { value: "a" } },
    );

    // when
    rerender({ value: "a" });
    rerender({ value: "b" });
    rerender({ value: "c" });

    // then
    expect(result.current).toBe(2);
  });

  it("scope가 바뀌면 값이 달라져도 세지 않는다", () => {
    // given
    const { result, rerender } = renderHook(
      ({ value, scope }) => useChangeCount(value, { scope }),
      { initialProps: { value: 10, scope: "7d" } },
    );

    // when
    rerender({ value: 40, scope: "30d" });
    const afterScope = result.current;
    rerender({ value: 41, scope: "30d" });

    // then
    expect(afterScope).toBe(0);
    expect(result.current).toBe(1);
  });

  it("increased를 주면 값이 늘 때만 센다", () => {
    // given
    const { result, rerender } = renderHook(
      ({ value }) => useChangeCount(value, { isChanged: increased }),
      { initialProps: { value: 10 } },
    );

    // when
    rerender({ value: 0 });
    const afterDrop = result.current;
    rerender({ value: 1 });

    // then
    expect(afterDrop).toBe(0);
    expect(result.current).toBe(1);
  });
});
