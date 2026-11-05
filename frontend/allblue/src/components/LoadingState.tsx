import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import Spinner from "./Spinner";

type LoadingStateProps = {
  /**
   * 스크린 리더가 읽을 문구. 화면에는 스피너만 보인다. 기본값 `"불러오는 중..."`
   */
  label?: string;
  /**
   * 불러오는 동안 자리를 잡아 둘 스켈레톤(`Skeleton`을 실제 화면 모양으로 쌓은 것). 스피너는 그 가운데에 겹친다.
   * 없으면 스피너만 보인다.
   */
  skeleton?: ReactNode;
  /** 위치·크기. 남은 높이 가운데에 두려면 `flex-1`을 준다. */
  className?: string;
  /**
   * 스켈레톤 전체 가운데에 스피너를 겹칠지. 기본 true.
   * 스켈레톤이 여러 덩어리라 전체 가운데가 어색하면 false로 두고, 스켈레톤 안의 원하는 자리에 `Spinner`를 직접 넣는다.
   */
  overlaySpinner?: boolean;
};

/**
 * 데이터를 불러오는 동안 보여 주는 상태. 스켈레톤 위 가운데에 스피너가 돌고, 문구는 스크린 리더가 읽는다.
 */
export default function LoadingState({
  label = "불러오는 중...",
  skeleton,
  className,
  overlaySpinner = true,
}: LoadingStateProps) {
  if (!skeleton) {
    return (
      <div
        role="status"
        className={cn("grid place-items-center py-8", className)}
      >
        <Spinner />
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div role="status" className={cn("relative", className)}>
      <div aria-hidden="true">{skeleton}</div>
      {overlaySpinner && (
        <div className="absolute inset-0 grid place-items-center">
          <Spinner />
        </div>
      )}
      <span className="sr-only">{label}</span>
    </div>
  );
}
