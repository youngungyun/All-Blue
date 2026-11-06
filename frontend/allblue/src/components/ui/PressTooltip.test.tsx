import { act, fireEvent, render, screen } from "@testing-library/react";
import { Tooltip } from "radix-ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PressTooltip from "./PressTooltip";

function renderTooltip() {
  render(
    <Tooltip.Provider delayDuration={0}>
      <PressTooltip content="설명 내용">
        <button type="button">대상</button>
      </PressTooltip>
    </Tooltip.Provider>,
  );
  return screen.getByRole("button", { name: "대상" });
}

/** 가짜 타이머로 누르는 시간을 정확히 흘린다. userEvent는 가짜 타이머에서 멈춰서 fireEvent를 쓴다. */
function holdFor(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("PressTooltip", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("터치로 꾹 누르는 동안 보이고 손을 떼면 닫힌다", () => {
    // given
    const trigger = renderTooltip();

    // when
    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    holdFor(300);
    const whilePressed = screen.queryByRole("tooltip")?.textContent;
    fireEvent.pointerUp(trigger, { pointerType: "touch" });

    // then
    expect(whilePressed).toBe("설명 내용");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("짧게 건드리면 열리지 않는다", () => {
    // given
    const trigger = renderTooltip();

    // when
    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    holdFor(100);
    fireEvent.pointerUp(trigger, { pointerType: "touch" });
    holdFor(1000);

    // then
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("누른 채 스크롤이 시작되면(pointercancel) 닫힌다", () => {
    // given
    const trigger = renderTooltip();
    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    holdFor(300);

    // when
    fireEvent.pointerCancel(trigger, { pointerType: "touch" });

    // then
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("마우스로 누르는 것은 꾹 누르기로 보지 않는다", () => {
    // given
    const trigger = renderTooltip();

    // when
    fireEvent.pointerDown(trigger, { pointerType: "mouse" });
    holdFor(1000);

    // then
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("마우스를 올리면 열린다", () => {
    // given
    const trigger = renderTooltip();

    // when
    fireEvent.pointerMove(trigger, { pointerType: "mouse" });
    holdFor(0);

    // then
    expect(screen.queryByRole("tooltip")?.textContent).toBe("설명 내용");
  });

  it("누르고 있는 동안에는 길게 누르기 메뉴를 막는다", () => {
    // given
    const trigger = renderTooltip();
    const beforePress = fireEvent.contextMenu(trigger);

    // when
    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    const whilePressed = fireEvent.contextMenu(trigger);

    // then
    expect(beforePress).toBe(true);
    expect(whilePressed).toBe(false);
  });
});
