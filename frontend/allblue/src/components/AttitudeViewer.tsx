import type { CSSProperties, ReactNode } from "react";
import type { Quaternion } from "../api/robots";
import { quaternionToCssMatrix } from "../lib/attitude";
import { cn } from "../lib/cn";

type AttitudeViewerProps = {
  /** 로봇 자세. null이면 회전 없이 흐리게 보여 준다. */
  q: Quaternion | null;
  /** 높이 같은 바깥 모양. 기본 높이는 `h-52` */
  className?: string;
  /** 그림 위에 겹쳐 둘 것(리플레이 시각 표시 등) */
  children?: ReactNode;
};

/** 로봇 몸체 크기(px): 폭(로봇 y), 길이(로봇 x, 화면 세로), 높이(로봇 z) */
const BODY = { width: 88, length: 120, height: 36 };

/** 면 하나를 몸체 가운데에 놓고 `transform`으로 제자리에 돌린다. */
function face(width: number, height: number, transform: string): CSSProperties {
  return {
    width,
    height,
    marginLeft: -width / 2,
    marginTop: -height / 2,
    transform,
  };
}

const FACES: { name: string; style: CSSProperties; className: string }[] = [
  {
    name: "top",
    style: face(BODY.width, BODY.length, `translateZ(${BODY.height / 2}px)`),
    className: "border-accent bg-accent-subtle",
  },
  {
    name: "bottom",
    style: face(
      BODY.width,
      BODY.length,
      `rotateY(180deg) translateZ(${BODY.height / 2}px)`,
    ),
    className: "border-border-strong bg-surface-muted",
  },
  {
    // 전방 면. 진행 방향이 보이도록 강조색으로 칠한다.
    name: "front",
    style: face(
      BODY.width,
      BODY.height,
      `rotateX(90deg) translateZ(${BODY.length / 2}px)`,
    ),
    className: "border-accent bg-accent",
  },
  {
    name: "back",
    style: face(
      BODY.width,
      BODY.height,
      `rotateX(-90deg) translateZ(${BODY.length / 2}px)`,
    ),
    className: "border-border-strong bg-surface-muted",
  },
  {
    name: "right",
    style: face(
      BODY.height,
      BODY.length,
      `rotateY(90deg) translateZ(${BODY.width / 2}px)`,
    ),
    className: "border-border-strong bg-surface",
  },
  {
    name: "left",
    style: face(
      BODY.height,
      BODY.length,
      `rotateY(-90deg) translateZ(${BODY.width / 2}px)`,
    ),
    className: "border-border-strong bg-surface",
  },
];

/**
 * 로봇 자세를 위에서 비스듬히 내려다본 3D 상자로 보여 준다. 라이브러리 없이 CSS 3D(`matrix3d`)로 돌린다.
 * 숫자(roll·pitch·yaw)는 카드에 따로 있으므로 이 그림은 스크린 리더에서 숨긴다.
 * 0.5초마다 바뀌는 값이라 전환 효과를 넣지 않는다.
 */
export default function AttitudeViewer({
  q,
  className,
  children,
}: AttitudeViewerProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative grid h-52 place-items-center overflow-hidden rounded-card bg-linear-to-b from-viewer-top via-viewer-mid to-viewer-bottom",
        className,
      )}
      style={{ perspective: 600 }}
    >
      <span className="absolute top-2 left-3 text-caption font-bold text-white">
        ↑ 전방
      </span>
      {/* 카메라 기울기: 위에서 50° 비스듬히 본다. */}
      <div
        style={{ transform: "rotateX(50deg)", transformStyle: "preserve-3d" }}
      >
        <div
          className={cn("relative size-0", q === null && "opacity-40")}
          style={{
            transform: q === null ? "none" : quaternionToCssMatrix(q),
            transformStyle: "preserve-3d",
          }}
        >
          {FACES.map(({ name, style, className }) => (
            <div
              key={name}
              className={cn(
                "absolute top-0 left-0 rounded-cell border",
                className,
              )}
              style={style}
            />
          ))}
        </div>
      </div>
      {q === null && (
        <span className="absolute bottom-3 text-label font-bold text-white">
          자세 정보 없음
        </span>
      )}
      {children}
    </div>
  );
}
