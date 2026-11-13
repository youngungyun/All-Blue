import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useThemeStore } from "../stores/themeStore";
import { useApplyTheme } from "./useApplyTheme";

describe("useApplyTheme", () => {
  beforeEach(() => {
    useThemeStore.setState(useThemeStore.getInitialState());
  });

  afterEach(() => {
    delete document.documentElement.dataset.theme;
    localStorage.clear();
  });

  it("시스템 설정이면 data-theme를 붙이지 않는다", () => {
    // given
    useThemeStore.setState({ preference: "system" });

    // when
    renderHook(() => useApplyTheme());

    // then
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("다크를 고르면 data-theme를 dark로 설정한다", () => {
    // given
    renderHook(() => useApplyTheme());

    // when
    act(() => useThemeStore.getState().setPreference("dark"));

    // then
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("시스템 설정으로 돌아가면 data-theme를 지운다", () => {
    // given
    useThemeStore.setState({ preference: "light" });
    renderHook(() => useApplyTheme());

    // when
    act(() => useThemeStore.getState().setPreference("system"));

    // then
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
});
