import { useEffect, useRef } from "react";
import { useThemeStore } from "../stores/themeStore";
import type { ThemePreference } from "../stores/themeStore";

/** 테마를 바꾸는 동안 `<html>`에 붙는 속성. `index.css`가 이 동안만 색을 부드럽게 바꾼다. */
export const THEME_CHANGING_ATTRIBUTE = "data-theme-changing";

/** 색 전환 길이(ms). `index.css`의 `[data-theme-changing]` 규칙과 같다. */
export const THEME_TRANSITION_MS = 200;

/**
 * 사용자 선택을 `<html data-theme>`에 반영한다.
 * `"system"`이면 속성을 지워 `index.css`의 `prefers-color-scheme`가 OS 설정을 따르게 한다.
 *
 * 선택을 바꿀 때는 200ms 동안 `<html>`에 `data-theme-changing`을 붙여 CSS가 색을 부드럽게 바꾸게 한다.
 * View Transitions API로 화면 전체를 크로스페이드하면 그동안 카메라 영상이 하드웨어 오버레이에서 빠져
 * OS 영상 보정(Windows 비디오 자동 향상 등)이 꺼진 색으로 잠깐 보이므로, 화면을 스냅숏하지 않는 CSS 전환을 쓴다.
 * 움직임 줄이기 설정과 첫 적용(새로고침)에서는 바로 바꾼다.
 * 앱에서 한 번만, 항상 렌더되는 `AppLayout`에서 호출한다.
 */
export function useApplyTheme(): void {
  const preference = useThemeStore((state) => state.preference);
  const isFirstApply = useRef(true);

  useEffect(() => {
    // 새로고침 직후는 index.html 스크립트가 이미 적용했으므로 효과 없이 맞춘다.
    if (isFirstApply.current) {
      isFirstApply.current = false;
      applyTheme(preference);
      return;
    }
    if (prefersReducedMotion()) {
      applyTheme(preference);
      return;
    }

    const root = document.documentElement;
    root.setAttribute(THEME_CHANGING_ATTRIBUTE, "");
    applyTheme(preference);
    const timer = setTimeout(
      () => root.removeAttribute(THEME_CHANGING_ATTRIBUTE),
      THEME_TRANSITION_MS,
    );
    // 전환 중에 다시 바꾸거나 화면이 사라지면 속성을 남기지 않는다. 다음 전환이 곧바로 다시 붙인다.
    return () => {
      clearTimeout(timer);
      root.removeAttribute(THEME_CHANGING_ATTRIBUTE);
    };
  }, [preference]);
}

/** 테마 선택을 `<html data-theme>`에 쓴다. */
function applyTheme(preference: ThemePreference): void {
  const root = document.documentElement;
  if (preference === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = preference;
  }
}

/** 사용자가 움직임 줄이기를 켰는지 확인한다. 켰으면 색 전환 없이 바로 바꾼다. */
function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
