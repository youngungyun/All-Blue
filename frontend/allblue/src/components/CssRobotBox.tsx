import type { CSSProperties } from "react";
import type { Angle } from "../api/robots";
import { angleToCssMatrix } from "../lib/attitude";
import { cn } from "../lib/cn";

type CssRobotBoxProps = {
  /** 로봇 자세. null이면 회전 없이 흐리게 보여 준다. */
  angle: Angle | null;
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
 * CSS 3D(`matrix3d`)로 돌리는 로봇 상자. 위에서 50° 비스듬히 본다. 전방이 화면 위쪽이다.
 * three.js 모델을 쓸 수 없거나(WebGL 없음, 모델 실패) 불러오는 동안 대신 보여 준다.
 */
export default function CssRobotBox({ angle }: CssRobotBoxProps) {
  return (
    <div
      className="absolute inset-0 grid place-items-center"
      style={{ perspective: 600 }}
    >
      <span className="absolute top-2 left-3 text-caption font-bold text-white">
        ↑ 전방
      </span>
      <div
        style={{ transform: "rotateX(50deg)", transformStyle: "preserve-3d" }}
      >
        <div
          className={cn("relative size-0", angle === null && "opacity-40")}
          style={{
            transform: angle === null ? "none" : angleToCssMatrix(angle),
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
    </div>
  );
}
