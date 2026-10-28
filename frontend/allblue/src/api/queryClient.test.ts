import { describe, expect, it } from "vitest";
import { ApiError } from "./client";
import { shouldRetry } from "./queryClient";

describe("shouldRetry", () => {
  it("4xx ApiError는 재시도하지 않는다", () => {
    // given
    const error = new ApiError({ status: 404, title: "Not Found" });

    // when
    const result = shouldRetry(0, error);

    // then
    expect(result).toBe(false);
  });

  it("5xx ApiError는 2번까지 재시도한다", () => {
    // given
    const error = new ApiError({ status: 503, title: "Service Unavailable" });

    // when
    const results = [0, 1, 2].map((count) => shouldRetry(count, error));

    // then
    expect(results).toEqual([true, true, false]);
  });

  it("네트워크 오류는 재시도한다", () => {
    // given
    const error = new TypeError("Failed to fetch");

    // when
    const result = shouldRetry(0, error);

    // then
    expect(result).toBe(true);
  });
});
