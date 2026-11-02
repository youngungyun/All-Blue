import { useCallback, useEffect, useState } from "react";
import type { RefObject } from "react";

/**
 * 요소 하나를 전체화면으로 열고 닫는다. Esc 같은 브라우저 동작으로 나가도 상태가 따라온다.
 *
 * @param ref 전체화면으로 보여 줄 요소
 * @returns `supported`가 false면 브라우저가 Fullscreen API를 지원하지 않는다(버튼을 숨긴다).
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  const supported =
    typeof document !== "undefined" &&
    typeof HTMLElement.prototype.requestFullscreen === "function";

  useEffect(() => {
    const handleChange = () =>
      setActive(
        ref.current !== null && document.fullscreenElement === ref.current,
      );
    document.addEventListener("fullscreenchange", handleChange);
    return () => document.removeEventListener("fullscreenchange", handleChange);
  }, [ref]);

  const toggle = useCallback(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    if (document.fullscreenElement === element) {
      void document.exitFullscreen();
    } else {
      element.requestFullscreen().catch((error: unknown) => {
        // 사용자 동작 없이 부르거나 정책으로 막히면 실패한다. 화면은 그대로 둔다.
        console.warn("[fullscreen] 전체화면으로 열지 못했습니다.", error);
      });
    }
  }, [ref]);

  return { supported, active, toggle };
}
