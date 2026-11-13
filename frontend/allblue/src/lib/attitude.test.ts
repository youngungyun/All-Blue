import { describe, expect, it } from "vitest";
import {
  robotToThreeQuaternion,
  quaternionToCssMatrix,
  quaternionToEuler,
  screenRotation,
} from "./attitude";

/** 축 하나로 `degrees`만큼 돌리는 쿼터니언 */
function aroundAxis(axis: "x" | "y" | "z", degrees: number) {
  const half = (degrees * Math.PI) / 360;
  return {
    w: Math.cos(half),
    x: axis === "x" ? Math.sin(half) : 0,
    y: axis === "y" ? Math.sin(half) : 0,
    z: axis === "z" ? Math.sin(half) : 0,
  };
}

function rounded(values: Record<string, number>) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      Math.round(value * 1000) / 1000 + 0,
    ]),
  );
}

describe("quaternionToEuler", () => {
  it("회전이 없으면 roll·pitch·yaw가 모두 0이다", () => {
    // given
    const q = { w: 1, x: 0, y: 0, z: 0 };

    // when
    const euler = quaternionToEuler(q);

    // then
    expect(rounded(euler)).toEqual({ roll: 0, pitch: 0, yaw: 0 });
  });

  it.each([
    ["x", 30, { roll: 30, pitch: 0, yaw: 0 }],
    ["y", 20, { roll: 0, pitch: 20, yaw: 0 }],
    ["z", 90, { roll: 0, pitch: 0, yaw: 90 }],
  ] as const)(
    "%s축으로 %d° 돌리면 그 각도만 바뀐다",
    (axis, degrees, expected) => {
      // given
      const q = aroundAxis(axis, degrees);

      // when
      const euler = quaternionToEuler(q);

      // then
      expect(rounded(euler)).toEqual(expected);
    },
  );

  it("짐벌락 근처에서도 pitch가 ±90을 넘지 않는다", () => {
    // given
    const q = aroundAxis("y", 90);

    // when
    const euler = quaternionToEuler(q);

    // then
    expect(rounded(euler).pitch).toBe(90);
  });

  it("길이가 1이 아닌 센서 값도 정규화해서 계산한다", () => {
    // given
    const q = {
      w: 2 * Math.cos(Math.PI / 4),
      x: 0,
      y: 0,
      z: 2 * Math.sin(Math.PI / 4),
    };

    // when
    const euler = quaternionToEuler(q);

    // then
    expect(rounded(euler).yaw).toBe(90);
  });

  it("길이가 0이면 회전 없음으로 본다", () => {
    // given
    const q = { w: 0, x: 0, y: 0, z: 0 };

    // when
    const euler = quaternionToEuler(q);

    // then
    expect(rounded(euler)).toEqual({ roll: 0, pitch: 0, yaw: 0 });
  });
});

describe("screenRotation", () => {
  it("왼쪽으로 90° 돌면(yaw +90) 화면 위를 보던 전방이 화면 왼쪽을 본다", () => {
    // given
    const m = screenRotation(aroundAxis("z", 90));
    const forwardOnScreen = [0, -1, 0];

    // when
    const turned = m.map(
      (row) =>
        Math.round(
          row.reduce((sum, value, i) => sum + value * forwardOnScreen[i], 0),
        ) + 0,
    );

    // then
    expect(turned).toEqual([-1, 0, 0]);
  });
});

describe("quaternionToCssMatrix", () => {
  it("회전이 없으면 단위 행렬이다", () => {
    // given
    const q = { w: 1, x: 0, y: 0, z: 0 };

    // when
    const matrix = quaternionToCssMatrix(q);

    // then
    expect(matrix).toBe(
      "matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)",
    );
  });
});

describe("robotToThreeQuaternion", () => {
  it("로봇 z(위) 회전은 three.js y 회전으로, y(왼쪽) 회전은 three.js -z 회전으로 옮긴다", () => {
    // given
    const half = Math.SQRT1_2;
    const yawLeft90 = { w: half, x: 0, y: 0, z: half };
    const pitch90 = { w: half, x: 0, y: half, z: 0 };

    // when
    const yaw = robotToThreeQuaternion(yawLeft90);
    const pitch = robotToThreeQuaternion(pitch90);

    // then
    expect(yaw.map((value) => Number(value.toFixed(6)))).toEqual([
      0,
      Number(half.toFixed(6)),
      0,
      Number(half.toFixed(6)),
    ]);
    expect(pitch.map((value) => Number(value.toFixed(6)))).toEqual([
      0,
      0,
      -Number(half.toFixed(6)),
      Number(half.toFixed(6)),
    ]);
  });

  it("길이가 1이 아니어도 정규화하고, 회전 없음은 그대로 둔다", () => {
    // given
    // when
    // then
    expect(robotToThreeQuaternion({ w: 2, x: 0, y: 0, z: 0 })).toEqual([
      0, 0, -0, 1,
    ]);
  });
});
