import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AttitudeViewerWithoutWebGl from "./AttitudeViewer";

type ModelProps = { onReady: () => void; onFail: () => void };

/**
 * WebGL이 있는 브라우저처럼 보이게 하고, three.js 모델 대신 버튼 두 개짜리 시험용 모델을 쓰는 `AttitudeViewer`를 불러온다.
 * WebGL 지원 여부는 모듈을 읽을 때 정해지므로, 전역을 바꾼 뒤 모듈을 다시 읽는다.
 */
async function loadWithWebGl() {
  vi.stubGlobal("WebGL2RenderingContext", class {});
  vi.resetModules();
  vi.doMock("./RobotModelViewer", () => ({
    default: ({ onReady, onFail }: ModelProps) => (
      <div>
        <button onClick={onReady}>모델 준비됨</button>
        <button onClick={onFail}>모델 실패</button>
      </div>
    ),
  }));
  const module = await import("./AttitudeViewer");
  return module.default;
}

const MODEL_SPINNER = "3D 모델을 불러오는 중";

describe("AttitudeViewer", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock("./RobotModelViewer");
    vi.resetModules();
  });

  it("모델을 불러오는 동안에는 스피너를 돌리고 자세 정보 없음은 숨긴다", async () => {
    // given
    const AttitudeViewer = await loadWithWebGl();

    // when
    render(<AttitudeViewer angle={null} />);
    await screen.findByText("모델 준비됨");

    // then
    expect(screen.getByLabelText(MODEL_SPINNER)).toBeDefined();
    expect(screen.queryByText("자세 정보 없음")).toBeNull();
  });

  it("모델을 불러오면 스피너를 걷고, 자세 값이 없으면 자세 정보 없음을 보여 준다", async () => {
    // given
    const AttitudeViewer = await loadWithWebGl();
    render(<AttitudeViewer angle={null} />);

    // when
    fireEvent.click(await screen.findByText("모델 준비됨"));

    // then
    expect(screen.queryByLabelText(MODEL_SPINNER)).toBeNull();
    expect(screen.getByText("자세 정보 없음")).toBeDefined();
  });

  it("모델을 불러온 뒤 자세 값이 있으면 스피너도 자세 정보 없음도 보이지 않는다", async () => {
    // given
    const AttitudeViewer = await loadWithWebGl();
    render(<AttitudeViewer angle={{ roll: 0, pitch: 0, yaw: 0 }} />);

    // when
    fireEvent.click(await screen.findByText("모델 준비됨"));

    // then
    expect(screen.queryByLabelText(MODEL_SPINNER)).toBeNull();
    expect(screen.queryByText("자세 정보 없음")).toBeNull();
  });

  it("모델을 불러오지 못하면 스피너 없이 CSS 상자로 바꾼다", async () => {
    // given
    const AttitudeViewer = await loadWithWebGl();
    render(<AttitudeViewer angle={null} />);

    // when
    fireEvent.click(await screen.findByText("모델 실패"));

    // then
    expect(screen.queryByLabelText(MODEL_SPINNER)).toBeNull();
    expect(screen.getByText("↑ 전방")).toBeDefined();
    expect(screen.getByText("자세 정보 없음")).toBeDefined();
  });

  it("WebGL이 없으면 스피너 없이 CSS 상자를 보여 준다", () => {
    // given
    // when
    render(<AttitudeViewerWithoutWebGl angle={null} />);

    // then
    expect(screen.queryByLabelText(MODEL_SPINNER)).toBeNull();
    expect(screen.getByText("↑ 전방")).toBeDefined();
    expect(screen.getByText("자세 정보 없음")).toBeDefined();
  });
});
