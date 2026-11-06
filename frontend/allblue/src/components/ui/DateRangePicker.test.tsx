import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kstDateToDate } from "../../lib/time";
import DateRangePicker from "./DateRangePicker";

describe("DateRangePicker", () => {
  beforeEach(() => {
    // 달력이 보여 줄 달을 고정한다. 날짜만 바꾸고 타이머는 그대로 둬서 userEvent가 멈추지 않게 한다.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-19T10:00:00.000+09:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("마지막 날 이후는 고를 수 없고 다음 달로 넘어가지 않는다", async () => {
    // given
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateRangePicker
        label="기간"
        value={undefined}
        onChange={onChange}
        maxDate={kstDateToDate("2026-10-19")}
      />,
    );
    await user.click(screen.getByRole("button", { name: "기간 기간 선택" }));

    // when
    const dayButton = (day: number) =>
      screen.getByRole("button", { name: new RegExp(`10월 ${day}일`) });
    await user.click(dayButton(20));

    // then
    expect(dayButton(19).hasAttribute("disabled")).toBe(false);
    expect(dayButton(20).hasAttribute("disabled")).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    // 달 이동 버튼은 disabled 대신 aria-disabled로 막힌다.
    expect(
      screen
        .getByRole("button", { name: /다음 달/ })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("초기화를 누르면 고른 기간을 비우고 팝오버는 열어 둔다", async () => {
    // given
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateRangePicker
        label="기간"
        value={{
          from: kstDateToDate("2026-10-12"),
          to: kstDateToDate("2026-10-19"),
        }}
        onChange={onChange}
      />,
    );
    await user.click(
      screen.getByRole("button", { name: "기간 2026-10-12 ~ 2026-10-19" }),
    );

    // when
    await user.click(screen.getByRole("button", { name: "기간 초기화" }));

    // then
    expect(onChange).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(screen.getByRole("button", { name: "기간 초기화" })).toBeDefined();
  });

  it("고른 기간이 없으면 초기화를 누를 수 없다", async () => {
    // given
    const user = userEvent.setup();
    render(
      <DateRangePicker label="기간" value={undefined} onChange={vi.fn()} />,
    );

    // when
    await user.click(screen.getByRole("button", { name: "기간 기간 선택" }));

    // then
    expect(
      screen
        .getByRole("button", { name: "기간 초기화" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
});
