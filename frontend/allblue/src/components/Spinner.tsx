import { LoaderCircle } from "lucide-react";
import { cn } from "../lib/cn";

type SpinnerProps = {
  /** 스크린 리더가 읽을 이름. 없으면 장식으로 보고 숨긴다(옆에 글자가 따로 있을 때). */
  label?: string;
  /** 크기·색. 기본 `size-6 text-fg-muted` */
  className?: string;
};

/**
 * 기다리는 동안 도는 원. 움직임 줄이기 설정이면 `index.css`가 애니메이션을 멈춰 정지한 아이콘으로 보인다.
 */
export default function Spinner({ label, className }: SpinnerProps) {
  return (
    <LoaderCircle
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("size-6 animate-spin text-fg-muted", className)}
    />
  );
}
