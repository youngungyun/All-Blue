import { useEffect, useRef } from "react";
import type { RefObject } from "react";

/** 글자를 입력하는 요소. 여기서 누른 키는 단축키로 보지 않는다. */
const TYPING_TARGET = "input, textarea, select, [contenteditable='true']";

/** 영역 단축키 동작 */
export type StageHotkeys = {
  /** null이면 재생·정지 단축키를 쓰지 않는다(영상이 없을 때). */
  onTogglePlay: (() => void) | null;
  /** null이거나 없으면 전체화면 단축키를 쓰지 않는다(브라우저 미지원). */
  onToggleFullscreen?: (() => void) | null;
};

/**
 * 재생 영역 단축키(Space·K: 재생·정지, F: 전체화면). 카메라 영상과 로봇 리플레이가 쓴다.
 * 페이지 어디서나 Space를 가로채면 스크롤이 막히므로,
 * 영역을 마지막으로 눌렀거나 영역 안에 포커스가 있을 때만 받는다.
 * 버튼에 포커스가 있으면 Space는 버튼이 직접 처리하므로 건드리지 않는다.
 */
export function useStageHotkeys(
  stageRef: RefObject<HTMLDivElement | null>,
  { onTogglePlay, onToggleFullscreen = null }: StageHotkeys,
) {
  const selectedRef = useRef(false);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const stage = stageRef.current;
      selectedRef.current =
        stage !== null &&
        event.target instanceof Node &&
        stage.contains(event.target);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      const stage = stageRef.current;
      const target = event.target;
      if (
        stage === null ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (target instanceof Element && target.closest(TYPING_TARGET) !== null)
      ) {
        return;
      }
      const focusInStage = target instanceof Node && stage.contains(target);
      if (!selectedRef.current && !focusInStage) {
        return;
      }
      const onButton =
        target instanceof Element && target.closest("button") !== null;
      const key = event.key.toLowerCase();

      if ((event.code === "Space" && !onButton) || key === "k") {
        if (onTogglePlay) {
          event.preventDefault();
          if (!event.repeat) {
            onTogglePlay();
          }
        }
      } else if (key === "f" && onToggleFullscreen && !event.repeat) {
        event.preventDefault();
        onToggleFullscreen();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [stageRef, onTogglePlay, onToggleFullscreen]);
}
