import { useEffect } from "react";
import { useThemeStore } from "../stores/themeStore";
import type { ThemePreference } from "../stores/themeStore";

/**
 * 사용자 선택을 `<html data-theme>`에 반영한다.
 * `"system"`이면 속성을 지워 `index.css`의 `prefers-color-scheme`가 OS 설정을 따르게 한다.
 *
 * 선택을 바꾸면 애니메이션 없이 바로 바꾼다.
 * View Transitions API로 화면 전체를 크로스페이드하면 그동안 카메라 영상이 하드웨어 오버레이에서 빠져
 * OS 영상 보정(Windows 비디오 자동 향상 등)이 꺼진 색으로 잠깐 보이고,
 * 모든 요소에 색 transition을 걸면 요소가 많은 화면(통계의 히트맵·그래프)에서 렉이 걸린다.
 * 앱에서 한 번만, 항상 렌더되는 `AppLayout`에서 호출한다.
 */
export function useApplyTheme(): void {
  const preference = useThemeStore((state) => state.preference);

  useEffect(() => {
    applyTheme(preference);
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
