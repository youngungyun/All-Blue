import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  readThemePreference,
  THEME_STORAGE_KEY,
  useThemeStore,
} from "./themeStore";

describe("themeStore", () => {
  beforeEach(() => {
    useThemeStore.setState(useThemeStore.getInitialState());
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("저장된 값이 없으면 시스템 설정을 따른다", () => {
    // given
    localStorage.removeItem(THEME_STORAGE_KEY);

    // when
    const preference = readThemePreference();

    // then
    expect(preference).toBe("system");
  });

  it("저장된 값이 이상하면 시스템 설정을 따른다", () => {
    // given
    localStorage.setItem(THEME_STORAGE_KEY, "blue");

    // when
    const preference = readThemePreference();

    // then
    expect(preference).toBe("system");
  });

  it("선택을 바꾸면 저장한다", () => {
    // given
    const { setPreference } = useThemeStore.getState();

    // when
    setPreference("dark");

    // then
    expect(useThemeStore.getState().preference).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
  });
});
