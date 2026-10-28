import { create } from "zustand";

/** 사용자가 고른 테마. `"system"`은 OS 설정을 따른다. */
export type ThemePreference = "system" | "light" | "dark";

/** 테마 선택을 저장하는 localStorage 키. `index.html`의 인라인 스크립트와 같아야 한다. */
export const THEME_STORAGE_KEY = "allblue-theme";

/** 값이 `ThemePreference` 중 하나인지 확인한다. */
function isThemePreference(value: unknown): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

/**
 * 저장된 테마 선택을 읽는다.
 *
 * @returns 저장 값이 없거나 이상하거나 저장소를 쓸 수 없으면 `"system"`
 */
export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

type ThemeState = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

/** 테마 선택 store. 선택을 바꾸면 localStorage에도 저장한다. */
export const useThemeStore = create<ThemeState>()((set) => ({
  preference: readThemePreference(),
  setPreference: (preference) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // 저장소를 쓸 수 없으면 이번 방문 동안만 유지한다.
    }
    set({ preference });
  },
}));
