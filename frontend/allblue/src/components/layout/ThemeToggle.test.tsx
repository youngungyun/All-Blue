import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useThemeStore } from "../../stores/themeStore";
import ThemeToggle from "./ThemeToggle";

describe("ThemeToggle", () => {
  beforeEach(() => {
    useThemeStore.setState(useThemeStore.getInitialState());
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("현재 선택한 테마를 선택된 라디오로 표시한다", () => {
    // given
    useThemeStore.setState({ preference: "system" });

    // when
    render(<ThemeToggle />);

    // then
    expect(screen.getByRole("radiogroup", { name: "화면 테마" })).toBeDefined();
    const system = screen.getByRole("radio", { name: "시스템 설정" });
    const dark = screen.getByRole("radio", { name: "다크 모드" });
    expect(system.getAttribute("aria-checked")).toBe("true");
    expect(dark.getAttribute("aria-checked")).toBe("false");
  });

  it("버튼을 누르면 테마 선택을 바꾼다", async () => {
    // given
    const user = userEvent.setup();
    render(<ThemeToggle />);

    // when
    await user.click(screen.getByRole("radio", { name: "다크 모드" }));

    // then
    expect(useThemeStore.getState().preference).toBe("dark");
    expect(
      screen
        .getByRole("radio", { name: "다크 모드" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("선택된 버튼을 다시 눌러도 선택이 풀리지 않는다", async () => {
    // given
    const user = userEvent.setup();
    useThemeStore.setState({ preference: "dark" });
    render(<ThemeToggle />);

    // when
    await user.click(screen.getByRole("radio", { name: "다크 모드" }));

    // then
    expect(useThemeStore.getState().preference).toBe("dark");
  });
});
