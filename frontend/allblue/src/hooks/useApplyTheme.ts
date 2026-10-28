import { useEffect, useRef } from "react";
import { useThemeStore } from "../stores/themeStore";
import type { ThemePreference } from "../stores/themeStore";

/**
 * 사용자 선택을 `<html data-theme>`에 반영한다.
 * `"system"`이면 속성을 지워 `index.css`의 `prefers-color-scheme`가 OS 설정을 따르게 한다.
 *
 * 선택을 바꿀 때는 View Transitions API로 화면을 크로스페이드한다.
 * 지원하지 않는 브라우저, 움직임 줄이기 설정, 첫 적용(새로고침)에서는 바로 바꾼다.
 * 앱에서 한 번만, 항상 렌더되는 `AppLayout`에서 호출한다.
 */
export function useApplyTheme(): void {
  const preference = useThemeStore((state) => state.preference);
  const isFirstApply = useRef(true);

  useEffect(() => {
    const apply = () => applyTheme(preference);

    // 새로고침 직후는 index.html 스크립트가 이미 적용했으므로 효과 없이 맞춘다.
    if (isFirstApply.current) {
      isFirstApply.current = false;
      apply();
      return;
    }
    if (canAnimateThemeChange()) {
      document.startViewTransition(apply);
    } else {
      apply();
    }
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

/** 브라우저가 View Transitions를 지원하고, 사용자가 움직임 줄이기를 켜지 않았는지 확인한다. */
function canAnimateThemeChange(): boolean {
  return (
    typeof document.startViewTransition === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
