import { cn } from "../lib/cn";

type SkeletonProps = {
  /** 크기·모양. 예: `"h-64 rounded-card"` */
  className?: string;
};

/**
 * 데이터가 오기 전 자리를 잡아 두는 회색 블록. 은은하게 깜빡인다(`animate-pulse`).
 * 실제 화면과 비슷한 모양으로 쌓아서, 데이터가 와도 레이아웃이 크게 흔들리지 않게 한다.
 * 장식이라 스크린 리더에서 숨긴다. 움직임 줄이기 설정이면 `index.css`가 깜빡임을 멈춘다.
 */
export default function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-control bg-surface-muted",
        className,
      )}
    />
  );
}
