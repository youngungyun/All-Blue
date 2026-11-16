import { describe, expect, it } from "vitest";
import {
  angleToCssMatrix,
  robotToThreeQuaternion,
  screenRotation,
} from "./attitude";

const LEVEL = { roll: 0, pitch: 0, yaw: 0 };

/** 화면 좌표계 벡터를 행렬로 돌리고 정수로 반올림한다. */
function rotate(m: number[][], vector: number[]) {
  return m.map(
    (row) =>
      Math.round(row.reduce((sum, value, i) => sum + value * vector[i], 0)) + 0,
  );
}

function fixed(values: number[]) {
  return values.map((value) => Number(value.toFixed(6)) + 0);
}

describe("screenRotation", () => {
  it("왼쪽으로 90° 돌면(yaw +90) 화면 위를 보던 전방이 화면 왼쪽을 본다", () => {
    // given
    const m = screenRotation({ roll: 0, pitch: 0, yaw: 90 });

    // when
    const forward = rotate(m, [0, -1, 0]);

    // then
    expect(forward).toEqual([-1, 0, 0]);
  });

  it("yaw 180과 -180은 같은 자세다", () => {
    // when
    const plus = screenRotation({ roll: 0, pitch: 0, yaw: 180 });
    const minus = screenRotation({ roll: 0, pitch: 0, yaw: -180 });

    // then
    expect(plus.map(fixed)).toEqual(minus.map(fixed));
  });

  it("머리를 숙이면(pitch +90) 전방이 바닥(보는 사람 반대쪽)을 본다", () => {
    // given
    const m = screenRotation({ roll: 0, pitch: 90, yaw: 0 });

    // when
    const forward = rotate(m, [0, -1, 0]);

    // then
    expect(forward).toEqual([0, 0, -1]);
  });

  it("오른쪽으로 기울면(roll +90) 위쪽 면이 화면 오른쪽을 본다", () => {
    // given
    const m = screenRotation({ roll: 90, pitch: 0, yaw: 0 });

    // when
    const up = rotate(m, [0, 0, 1]);

    // then
    expect(up).toEqual([1, 0, 0]);
  });
});

describe("angleToCssMatrix", () => {
  it("회전이 없으면 단위 행렬이다", () => {
    // when
    const matrix = angleToCssMatrix(LEVEL);

    // then
    expect(matrix).toBe(
      "matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)",
    );
  });
});

describe("robotToThreeQuaternion", () => {
  it("로봇 z(위) 회전은 three.js y 회전으로, y(왼쪽) 회전은 three.js -z 회전으로 옮긴다", () => {
    // given
    const half = Number(Math.SQRT1_2.toFixed(6));

    // when
    const yaw = robotToThreeQuaternion({ roll: 0, pitch: 0, yaw: 90 });
    const pitch = robotToThreeQuaternion({ roll: 0, pitch: 90, yaw: 0 });
    const roll = robotToThreeQuaternion({ roll: 90, pitch: 0, yaw: 0 });

    // then
    expect(fixed(yaw)).toEqual([0, half, 0, half]);
    expect(fixed(pitch)).toEqual([0, 0, -half, half]);
    expect(fixed(roll)).toEqual([half, 0, 0, half]);
  });

  it("각도가 모두 0이면 회전 없음이다", () => {
    // when
    const quaternion = robotToThreeQuaternion(LEVEL);

    // then
    expect(fixed(quaternion)).toEqual([0, 0, 0, 1]);
  });
});
