import type { Quaternion } from "../api/robots";

/** 로봇 자세(도). 축 기준은 `quaternionToEuler` 참고 */
export type EulerDegrees = { roll: number; pitch: number; yaw: number };

/** 3×3 행렬. `m[행][열]` */
type Matrix3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];

const RAD_TO_DEG = 180 / Math.PI;

/**
 * 길이를 1로 맞춘다. 센서 값은 반올림 때문에 길이가 정확히 1이 아니다.
 *
 * @returns 길이가 0이면 회전 없음(`w = 1`)
 */
function normalize({ w, x, y, z }: Quaternion): Quaternion {
  const length = Math.hypot(w, x, y, z);
  if (length === 0) {
    return { w: 1, x: 0, y: 0, z: 0 };
  }
  return { w: w / length, x: x / length, y: y / length, z: z / length };
}

/**
 * 쿼터니언을 roll·pitch·yaw(도)로 바꾼다.
 *
 * 로봇 IMU 축 방향이 명세에 없어서 일반적인 항공 기준을 쓴다: x 전방, y 왼쪽, z 위,
 * 회전 순서 ZYX(yaw → pitch → roll). 실제 로봇과 다르면 이 함수만 고친다.
 * pitch가 ±90°에 가까우면(짐벌락) roll과 yaw가 불안정하므로 pitch만 ±90으로 자른다.
 */
export function quaternionToEuler(quaternion: Quaternion): EulerDegrees {
  const { w, x, y, z } = normalize(quaternion);
  const roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
  const sinPitch = Math.max(-1, Math.min(1, 2 * (w * y - z * x)));
  const pitch = Math.asin(sinPitch);
  const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  return {
    roll: roll * RAD_TO_DEG,
    pitch: pitch * RAD_TO_DEG,
    yaw: yaw * RAD_TO_DEG,
  };
}

/** 쿼터니언의 회전 행렬(로봇 좌표계: x 전방, y 왼쪽, z 위) */
function rotationMatrix(quaternion: Quaternion): Matrix3 {
  const { w, x, y, z } = normalize(quaternion);
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

/**
 * 로봇 좌표계 → 화면(CSS) 좌표계. 위에서 내려다본 화면이라
 * 로봇 전방(x)은 화면 위(−y), 왼쪽(y)은 화면 왼쪽(−x), 위(z)는 보는 사람 쪽(+z)이다.
 * 대칭 행렬이라 역행렬도 같다.
 */
const ROBOT_TO_SCREEN: Matrix3 = [
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, 1],
];

function multiply(a: Matrix3, b: Matrix3): Matrix3 {
  const cell = (row: number, column: number) =>
    a[row][0] * b[0][column] +
    a[row][1] * b[1][column] +
    a[row][2] * b[2][column];
  return [
    [cell(0, 0), cell(0, 1), cell(0, 2)],
    [cell(1, 0), cell(1, 1), cell(1, 2)],
    [cell(2, 0), cell(2, 1), cell(2, 2)],
  ];
}

/**
 * 쿼터니언 회전을 화면 좌표계 행렬로 바꾼다. `transform: matrix3d(...)`로 쓴다.
 *
 * @returns 화면 좌표계 3×3 회전 행렬
 */
export function screenRotation(quaternion: Quaternion): Matrix3 {
  return multiply(
    multiply(ROBOT_TO_SCREEN, rotationMatrix(quaternion)),
    ROBOT_TO_SCREEN,
  );
}

/**
 * CSS `matrix3d()` 값. CSS는 열 순서(column-major)로 받는다.
 *
 * @example
 * element.style.transform = quaternionToCssMatrix(q);
 */
export function quaternionToCssMatrix(quaternion: Quaternion): string {
  const m = screenRotation(quaternion);
  const values = [
    m[0][0],
    m[1][0],
    m[2][0],
    0,
    m[0][1],
    m[1][1],
    m[2][1],
    0,
    m[0][2],
    m[1][2],
    m[2][2],
    0,
    0,
    0,
    0,
    1,
  ];
  return `matrix3d(${values.map((value) => Number(value.toFixed(6))).join(", ")})`;
}

/**
 * 로봇 자세 쿼터니언을 three.js 좌표계의 쿼터니언 성분 `[x, y, z, w]`로 바꾼다. `Quaternion.set(...)`에 그대로 넣는다.
 *
 * 로봇(IMU)은 x 전방·y 왼쪽·z 위, three.js 로봇 모델(`public/models/robot.glb`, Blender에서 Y-up으로 내보냄)은
 * x 전방·y 위·z 오른쪽이다. 축 바꿈 R(x→x, y→-z, z→y)이 회전이라 벡터 성분만 같은 규칙으로 옮기면 된다.
 *
 * @example
 * model.quaternion.set(...robotToThreeQuaternion(q));
 */
export function robotToThreeQuaternion(
  quaternion: Quaternion,
): [number, number, number, number] {
  const { w, x, y, z } = normalize(quaternion);
  return [x, z, -y, w];
}
