import { useEffect } from "react";
import type { RefObject } from "react";
import {
  SIGNAL_LANES,
  SIGNAL_WINDOW_MS,
  laneSampleTimes,
  signalHeight,
} from "../../lib/signalTrace";
import type { SignalLane, SignalPulse } from "../../lib/signalTrace";

/** 움직임을 줄인 환경에서 다시 그리는 간격(ms). 선이 미끄러지듯 흐르지 않고 띄엄띄엄 바뀐다. */
const REDUCED_MOTION_FRAME_MS = 500;
/** 선을 계산하는 가로 간격(CSS px) */
const SAMPLE_STEP_PX = 2;
/** 세로 눈금 간격(ms) */
const GRID_STEP_MS = 1_000;
/** 높이 1인 파동이 차지하는 비율(줄 높이 대비) */
const AMPLITUDE_RATIO = 0.4;
/** 왼쪽 줄 이름 칸 폭(CSS px) */
const LABEL_WIDTH = 76;

type Palette = {
  lanes: Record<SignalLane, string>;
  grid: string;
  text: string;
  connection: string;
};

/**
 * 테마(라이트/다크)에 맞는 색을 `index.css` 토큰에서 읽는다.
 *
 * 토큰 값은 `light-dark(...)`라 canvas가 그대로 받지 못한다. 요소의 `color`에 넣어 브라우저가 계산한 `rgb(...)`로 바꿔 읽는다.
 */
function readPalette(element: HTMLElement): Palette {
  const original = element.style.color;
  const resolve = (name: string) => {
    element.style.color = `var(${name})`;
    return getComputedStyle(element).color;
  };
  const palette = {
    lanes: {
      heartbeat: resolve("--color-bad"),
      state: resolve("--color-ok"),
      collection: resolve("--color-accent"),
    },
    grid: resolve("--color-border"),
    text: resolve("--color-fg-muted"),
    connection: resolve("--color-warn"),
  };
  element.style.color = original;
  return palette;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 캔버스 픽셀 크기를 화면 크기 × 기기 배율에 맞춘다. 크기가 그대로면 아무것도 하지 않는다. */
function fitCanvas(canvas: HTMLCanvasElement): {
  width: number;
  height: number;
  ratio: number;
} {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (
    canvas.width !== Math.round(width * ratio) ||
    canvas.height !== Math.round(height * ratio)
  ) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  return { width, height, ratio };
}

function draw(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  pulses: readonly SignalPulse[],
  now: number,
  palette: Palette,
) {
  const { width, height, ratio } = fitCanvas(canvas);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const plotWidth = width - LABEL_WIDTH;
  if (plotWidth <= 0 || height === 0) {
    return;
  }
  const laneHeight = height / SIGNAL_LANES.length;
  const xOf = (at: number) =>
    LABEL_WIDTH + plotWidth - ((now - at) / SIGNAL_WINDOW_MS) * plotWidth;

  // 1초 눈금과 줄 경계. 눈금이 시간과 함께 흘러가야 선이 움직이는 것처럼 보인다.
  context.strokeStyle = palette.grid;
  context.lineWidth = 1;
  context.beginPath();
  const firstTick =
    Math.ceil((now - SIGNAL_WINDOW_MS) / GRID_STEP_MS) * GRID_STEP_MS;
  for (let tick = firstTick; tick <= now; tick += GRID_STEP_MS) {
    const x = Math.round(xOf(tick)) + 0.5;
    context.moveTo(x, 0);
    context.lineTo(x, height);
  }
  for (let lane = 1; lane < SIGNAL_LANES.length; lane++) {
    const y = Math.round(lane * laneHeight) + 0.5;
    context.moveTo(0, y);
    context.lineTo(width, y);
  }
  context.moveTo(LABEL_WIDTH + 0.5, 0);
  context.lineTo(LABEL_WIDTH + 0.5, height);
  context.stroke();

  // 연결 상태 변경: 모든 줄을 가로지르는 세로 점선과 글자
  context.font = "12px sans-serif";
  context.textBaseline = "top";
  context.textAlign = "left";
  for (const pulse of pulses) {
    if (pulse.kind !== "connection" || pulse.label === undefined) {
      continue;
    }
    const x = xOf(pulse.at);
    context.strokeStyle = palette.connection;
    context.setLineDash([3, 3]);
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = palette.connection;
    context.fillText(`연결 ${pulse.label}`, x + 4, 4);
  }

  SIGNAL_LANES.forEach(({ kind, label }, index) => {
    const top = index * laneHeight;
    const middle = top + laneHeight / 2;
    const amplitude = laneHeight * AMPLITUDE_RATIO;
    const color = palette.lanes[kind];

    // 줄 이름
    context.fillStyle = palette.text;
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.font = "12px sans-serif";
    context.fillText(label, 8, middle);

    // 수거 기록 줄은 스파이크 위에 종 이름을 쓴다.
    if (kind === "collection") {
      context.fillStyle = color;
      context.textAlign = "center";
      context.textBaseline = "top";
      for (const pulse of pulses) {
        if (pulse.kind === "collection" && pulse.label !== undefined) {
          context.fillText(pulse.label, xOf(pulse.at + 60), top + 2);
        }
      }
    }

    // 신호 선
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.lineJoin = "round";
    context.beginPath();
    const stepMs = (SAMPLE_STEP_PX / plotWidth) * SIGNAL_WINDOW_MS;
    laneSampleTimes(pulses, kind, now - SIGNAL_WINDOW_MS, now, stepMs).forEach(
      (at, i) => {
        const x = xOf(at);
        const y = middle - signalHeight(pulses, kind, at) * amplitude;
        if (i === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      },
    );
    context.stroke();

    // 오른쪽 끝(지금)의 점
    context.fillStyle = color;
    context.beginPath();
    context.arc(
      width - 3,
      middle - signalHeight(pulses, kind, now) * amplitude,
      3,
      0,
      Math.PI * 2,
    );
    context.fill();
  });
}

/**
 * 파동을 캔버스에 심전도처럼 그린다. 위에서부터 heartbeat, 로봇 상태, 수거 기록을 한 줄씩 그리고,
 * 오른쪽이 지금이고 12초 전까지 왼쪽으로 흘러간다.
 *
 * 매 프레임(`requestAnimationFrame`) 다시 그리고, 움직임을 줄인 환경에서는 0.5초마다 그린다.
 * 캔버스를 쓸 수 없는 환경(jsdom)에서는 아무것도 하지 않는다.
 *
 * @param canvas 그릴 캔버스
 * @param pulses 그릴 파동(`useSignalFeed`의 ref). 프레임마다 최신 값을 읽는다.
 */
export function useSignalCanvas(
  canvas: RefObject<HTMLCanvasElement | null>,
  pulses: RefObject<SignalPulse[]>,
): void {
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) {
      return;
    }
    const reduced = prefersReducedMotion();
    let palette = readPalette(element);
    let frames = 0;
    let lastDrawn = 0;
    let frame = 0;

    const render = (time: number) => {
      frame = requestAnimationFrame(render);
      if (reduced && time - lastDrawn < REDUCED_MOTION_FRAME_MS) {
        return;
      }
      lastDrawn = time;
      // 테마가 바뀌어도 따라가도록 가끔 색을 다시 읽는다.
      if (++frames % 60 === 0) {
        palette = readPalette(element);
      }
      draw(context, element, pulses.current, Date.now(), palette);
    };
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [canvas, pulses]);
}
