import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useThemeStore } from "../stores/themeStore";
import {
  THEME_CHANGING_ATTRIBUTE,
  THEME_TRANSITION_MS,
  useApplyTheme,
} from "./useApplyTheme";

describe("useApplyTheme", () => {
  beforeEach(() => {
    useThemeStore.setState(useThemeStore.getInitialState());
  });

  afterEach(() => {
    delete document.documentElement.dataset.theme;
    document.documentElement.removeAttribute(THEME_CHANGING_ATTRIBUTE);
    localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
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

  it("처음 적용할 때는 색 전환 없이 바로 바꾼다", () => {
    // given
    useThemeStore.setState({ preference: "dark" });

    // when
    renderHook(() => useApplyTheme());

    // then
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(
      document.documentElement.hasAttribute(THEME_CHANGING_ATTRIBUTE),
    ).toBe(false);
  });

  it("선택을 바꾸면 200ms 동안만 색 전환 속성을 붙인다", () => {
    // given
    vi.useFakeTimers();
    renderHook(() => useApplyTheme());

    // when
    act(() => useThemeStore.getState().setPreference("dark"));
    const whileChanging = document.documentElement.hasAttribute(
      THEME_CHANGING_ATTRIBUTE,
    );
    act(() => vi.advanceTimersByTime(THEME_TRANSITION_MS));

    // then
    expect(whileChanging).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(
      document.documentElement.hasAttribute(THEME_CHANGING_ATTRIBUTE),
    ).toBe(false);
  });

  it("움직임 줄이기 설정이면 색 전환 없이 바로 바꾼다", () => {
    // given
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query === "(prefers-reduced-motion: reduce)",
          media: query,
        }) as MediaQueryList,
    );
    renderHook(() => useApplyTheme());

    // when
    act(() => useThemeStore.getState().setPreference("dark"));

    // then
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(
      document.documentElement.hasAttribute(THEME_CHANGING_ATTRIBUTE),
    ).toBe(false);
  });

  it("화면이 사라지면 색 전환 속성을 남기지 않는다", () => {
    // given
    vi.useFakeTimers();
    const { unmount } = renderHook(() => useApplyTheme());
    act(() => useThemeStore.getState().setPreference("dark"));

    // when
    unmount();

    // then
    expect(
      document.documentElement.hasAttribute(THEME_CHANGING_ATTRIBUTE),
    ).toBe(false);
  });
});
