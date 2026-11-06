import Skeleton from "./Skeleton";

type SkeletonRowsProps = {
  /** 쌓을 블록 수 */
  count: number;
  /** 블록 하나의 크기·모양. 예: `"h-10"` */
  className?: string;
};

/** 같은 모양의 `Skeleton`을 `count`개 늘어놓는다. 간격은 부모의 `gap`이 정한다. */
export default function SkeletonRows({ count, className }: SkeletonRowsProps) {
  return Array.from({ length: count }, (_, index) => (
    <Skeleton key={index} className={className} />
  ));
}
