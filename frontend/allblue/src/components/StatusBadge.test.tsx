import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import StatusBadge from "./StatusBadge";

/** 배지의 점(aria-hidden) 안에서 움직이는 요소 수 */
function animatedDots(badge: HTMLElement) {
  return badge.querySelectorAll(
    "[aria-hidden=true] .animate-heartbeat, [aria-hidden=true] .animate-heartbeat-ring",
  ).length;
}

describe("StatusBadge", () => {
  it("beating이면 점과 퍼지는 고리가 뛴다", () => {
    // given
    render(<StatusBadge tone="ok" label="정상" beating />);

    // when
    const badge = screen.getByText("정상");

    // then
    expect(animatedDots(badge)).toBe(2);
  });

  it("기본은 점이 움직이지 않는다", () => {
    // given
    render(<StatusBadge tone="bad" label="끊김" />);

    // when
    const badge = screen.getByText("끊김");

    // then
    expect(animatedDots(badge)).toBe(0);
  });
});
