import { lazy, Suspense, useCallback, useState } from "react";
import type { ReactNode } from "react";
import type { Angle } from "../api/robots";
import { cn } from "../lib/cn";
import CssRobotBox from "./CssRobotBox";
import Spinner from "./Spinner";

type AttitudeViewerProps = {
  /** 로봇 자세. null이면 회전 없이 흐리게 보여 준다. */
  angle: Angle | null;
  /** `angle`이 null일 때 그림 아래에 쓰는 글자. 기본은 "자세 정보 없음"(센서 이상) */
  emptyLabel?: string;
  /** 높이 같은 바깥 모양. 기본 높이는 `h-52` */
  className?: string;
  /** 그림 위에 겹쳐 둘 것(리플레이 시각 표시 등) */
  children?: ReactNode;
};

/** three.js 로봇 모델. 라이브러리가 커서 이 그림이 처음 보일 때 따로 불러온다. */
const RobotModelViewer = lazy(() => import("./RobotModelViewer"));

/** WebGL을 쓸 수 있는 브라우저인지. jsdom(테스트)과 오래된 브라우저는 CSS 상자로 그린다. */
const WEBGL_SUPPORTED =
  typeof window !== "undefined" &&
  typeof window.WebGL2RenderingContext !== "undefined";

/**
 * 로봇 자세를 3D로 보여 준다. 기본은 three.js 로봇 모델이고, WebGL이 없거나 모델을 불러오지 못하면
 * 위에서 비스듬히 내려다본 CSS 3D 상자(`CssRobotBox`)로 대신한다.
 *
 * - 스피너는 모델(코드와 glb 파일)을 불러오는 동안에만 돈다. 자세 데이터를 기다리는 것과는 상관없다.
 * - 모델을 불러온 뒤에도 자세(`angle`)가 없으면 회전 없이 흐리게 두고 `emptyLabel`(기본 "자세 정보 없음")을 보여 준다.
 *
 * 숫자(roll·pitch·yaw)는 카드에 따로 있으므로 이 그림은 스크린 리더에서 숨긴다.
 * 0.5초마다 바뀌는 값이라 전환 효과를 넣지 않는다.
 */
export default function AttitudeViewer({
  angle,
  emptyLabel = "자세 정보 없음",
  className,
  children,
}: AttitudeViewerProps) {
  const [modelFailed, setModelFailed] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const showModel = WEBGL_SUPPORTED && !modelFailed;
  const loadingModel = showModel && !modelReady;
  const markModelReady = useCallback(() => setModelReady(true), []);
  const markModelFailed = useCallback(() => setModelFailed(true), []);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative grid h-52 place-items-center overflow-hidden rounded-card bg-linear-to-b from-viewer-top via-viewer-mid to-viewer-bottom",
        className,
      )}
    >
      {showModel ? (
        <Suspense fallback={null}>
          <div
            className={cn("absolute inset-0", angle === null && "opacity-40")}
          >
            <RobotModelViewer
              angle={angle}
              onReady={markModelReady}
              onFail={markModelFailed}
            />
          </div>
        </Suspense>
      ) : (
        <CssRobotBox angle={angle} />
      )}
      {loadingModel && (
        <div className="absolute inset-0 grid place-items-center">
          <Spinner
            label="3D 모델을 불러오는 중"
            className="size-10 text-white/80"
          />
        </div>
      )}
      {angle === null && !loadingModel && (
        <span className="absolute bottom-3 text-label font-bold text-white">
          {emptyLabel}
        </span>
      )}
      {children}
    </div>
  );
}
