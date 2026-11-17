import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RobotState } from "../../api/robots";
import { server } from "../../mocks/server";
import { STALL_MS, STATS_INTERVAL_MS } from "../../realtime/whep";
import { useRobotStateStore } from "../../stores/robotStateStore";
import {
  createFakePeers,
  fakeMediaStream,
} from "../../test/fakePeerConnection";
import CameraStage from "./CameraStage";

const WHEP_URL = "http://localhost:8889/robot-front/whep";
const BOTTOM_WHEP_URL = "http://localhost:8889/robot-bottom/whep";
let sessionCount = 0;

/** 미디어 서버가 `postStatus`로 응답하게 한다. */
function mediaServer(postStatus = 201) {
  sessionCount += 1;
  const sessionPath = `/robot-front/whep/camera-${sessionCount}`;
  server.use(
    http.post(WHEP_URL, () =>
      postStatus === 201
        ? new HttpResponse("v=0 answer", {
            status: 201,
            headers: { Location: sessionPath },
          })
        : new HttpResponse(null, { status: postStatus }),
    ),
    http.delete(`http://localhost:8889${sessionPath}`, () =>
      HttpResponse.text(""),
    ),
  );
}

/** 미뤄 둔 작업(연결 시도, 통계 확인)을 시간을 `ms`만큼 흘리며 돌린다. */
async function advance(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.advanceTimersByTimeAsync(0);
  });
}

/**
 * 버튼을 누른다. 가짜 타이머에서는 userEvent가 내부의 setTimeout(0)을 기다리다 멈춰서 fireEvent를 쓴다.
 */
function click(element: HTMLElement) {
  act(() => {
    fireEvent.click(element);
  });
}

function renderCard() {
  const fake = createFakePeers();
  const view = render(
    <CameraStage
      camera="front"
      createPeerConnection={fake.createPeerConnection}
    />,
  );
  return { ...fake, view };
}

/** 스크린 리더에 알리는 영상 상태 글자. 예: `"정상"`, `"끊김"` */
function videoStatus() {
  return screen.getByRole("status").textContent?.split(": ")[1];
}

/** 영상 영역(전체화면이 되는 요소) */
function stage() {
  const element =
    screen.getByLabelText("로봇 전방 카메라 실시간 영상").parentElement;
  if (element === null) {
    throw new Error("영상 영역이 없습니다.");
  }
  return element;
}

describe("CameraStage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 첫 연결을 미루는 동작은 whep.test.ts에서 확인한다. 여기서는 영상 영역이 그려지면 바로 연결한다.
    vi.stubGlobal("requestIdleCallback", (run: () => void) => {
      run();
      return 0;
    });
    vi.stubGlobal("cancelIdleCallback", () => {});
    vi.spyOn(console, "warn").mockImplementation(() => {
      // 실패 경로를 일부러 만든다.
    });
  });
  afterEach(async () => {
    // 공통 setup의 cleanup보다 먼저 영상 영역을 내리고, 그때 보낸 세션 DELETE가 이 테스트의 핸들러에서 끝나도록 기다린다.
    cleanup();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    vi.unstubAllGlobals();
    vi.useRealTimers();
    // 전체화면 테스트가 jsdom에 붙인 함수를 다음 테스트에 남기지 않는다.
    Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
    Reflect.deleteProperty(document, "exitFullscreen");
    Reflect.deleteProperty(document, "fullscreenElement");
  });

  it("연결하는 동안 스피너와 연결 중 글자를 보여 주고, 헤더에는 상태 배지가 없다", async () => {
    // given
    mediaServer();

    // when
    renderCard();
    await advance();

    // then
    expect(videoStatus()).toBe("연결 중");
    expect(screen.getByRole("img", { name: "영상 연결 중" })).toBeDefined();
    expect(screen.getByText("영상 연결 중")).toBeDefined();
    expect(screen.queryByText("스트리밍 상태")).toBeNull();
  });

  it("영상을 불러오는 중이거나 연결에 실패하면 수심을 보여 주지 않는다", async () => {
    // given
    act(() =>
      useRobotStateStore.getState().receive({
        ts: "2026-10-19T09:35:00.000+09:00",
        depth_m: 12.44,
        angle: null,
        rc: "stop",
      }),
    );
    mediaServer(404);

    // when
    renderCard();
    const connecting = screen.queryByText(/^수심/);
    await advance();

    // then
    expect(connecting).toBeNull();
    expect(videoStatus()).toBe("끊김");
    expect(screen.queryByText(/^수심/)).toBeNull();
  });

  it("프레임이 들어오면 정상 상태를 알리고 LIVE, 현재 수심을 보여 준다", async () => {
    // given
    mediaServer();
    const { latest } = renderCard();
    await advance();
    act(() => latest().emitTrack(fakeMediaStream()));
    const state: RobotState = {
      ts: "2026-10-19T09:35:00.000+09:00",
      depth_m: 12.44,
      angle: null,
      rc: "stop",
    };
    act(() => useRobotStateStore.getState().receive(state));

    // when
    latest().framesDecoded = 1;
    await advance(STATS_INTERVAL_MS);

    // then
    expect(videoStatus()).toBe("정상");
    expect(screen.getByText("LIVE")).toBeDefined();
    expect(screen.getByText("수심 12.4 m")).toBeDefined();
    expect(screen.queryByRole("img", { name: "영상 연결 중" })).toBeNull();
  });

  it("새 프레임이 끊기면 영상 정지 상태를 알리고 마지막 화면 안내를 보여 준다", async () => {
    // given
    mediaServer();
    const { latest } = renderCard();
    await advance();
    latest().framesDecoded = 1;
    await advance(STATS_INTERVAL_MS);

    // when
    await advance(STALL_MS + STATS_INTERVAL_MS);

    // then
    expect(videoStatus()).toBe("영상 정지");
    expect(screen.queryByText("LIVE")).toBeNull();
    expect(
      screen.getByText(
        "새 영상이 들어오지 않습니다. 마지막 화면을 보여 주는 중입니다.",
      ),
    ).toBeDefined();
  });

  it("송출이 없어 연결에 실패하면 스피너 대신 실패 메시지와 끊김을 보여 주고 다시 연결 버튼은 두지 않는다", async () => {
    // given
    mediaServer(404);

    // when
    renderCard();
    await advance();

    // then
    expect(videoStatus()).toBe("끊김");
    expect(screen.getByText("영상 연결에 실패했습니다.")).toBeDefined();
    expect(
      screen.getByText("송출이 시작되면 자동으로 다시 연결합니다."),
    ).toBeDefined();
    expect(screen.queryByRole("img", { name: "영상 연결 중" })).toBeNull();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("실패한 뒤 스스로 다시 붙는 동안에도 끊김과 실패 메시지를 유지한다", async () => {
    // given
    mediaServer(404);
    const { peers } = renderCard();
    await advance();

    // when
    await advance(2_000);

    // then
    expect(peers).toHaveLength(2);
    expect(videoStatus()).toBe("끊김");
    expect(screen.getByText("영상 연결에 실패했습니다.")).toBeDefined();
    expect(screen.queryByRole("img", { name: "영상 연결 중" })).toBeNull();
  });

  it("다시 붙은 뒤 첫 프레임이 들어오면 끊김에서 정상으로 돌아온다", async () => {
    // given
    mediaServer(404);
    const { latest } = renderCard();
    await advance();
    mediaServer();
    await advance(2_000);

    // when
    latest().framesDecoded = 1;
    await advance(STATS_INTERVAL_MS);

    // then
    expect(videoStatus()).toBe("정상");
    expect(screen.queryByText("영상 연결에 실패했습니다.")).toBeNull();
  });

  it("연결 중·실패 표시는 마우스를 받지 않아 전체화면 버튼을 가리지 않는다", async () => {
    // given
    HTMLElement.prototype.requestFullscreen = vi.fn(() => Promise.resolve());
    mediaServer();
    renderCard();
    await advance();
    const connecting = screen.getByRole("img", { name: "영상 연결 중" });

    // when
    // then
    // 영상 위를 덮는 표시 층(absolute)이 마우스를 받지 않아야 한다.
    expect(connecting.closest(".absolute")?.className).toContain(
      "pointer-events-none",
    );
    expect(
      screen.getByRole("button", { name: "전체화면으로 보기" }).className,
    ).toContain("z-10");
  });

  it("연결에 실패한 상태에서도 전체화면 버튼으로 영상 영역을 전체화면으로 연다", async () => {
    // given
    const requestFullscreen = vi.fn(() => Promise.resolve());
    HTMLElement.prototype.requestFullscreen = requestFullscreen;
    mediaServer(404);
    renderCard();
    await advance();

    // when
    click(screen.getByRole("button", { name: "전체화면으로 보기" }));

    // then
    expect(screen.getByText("영상 연결에 실패했습니다.")).toBeDefined();
    expect(requestFullscreen.mock.contexts).toEqual([stage()]);
  });

  it("영상 영역을 누른 뒤 Space를 누르면 멈추고 다시 누르면 재생한다", async () => {
    // given
    mediaServer();
    const { latest } = renderCard();
    await advance();
    latest().framesDecoded = 1;
    await advance(STATS_INTERVAL_MS);
    fireEvent.pointerDown(stage());

    // when
    fireEvent.keyDown(document.body, { code: "Space", key: " " });
    const pausedChip = screen.queryByText("일시정지");
    fireEvent.keyDown(document.body, { code: "KeyK", key: "k" });

    // then
    expect(pausedChip).not.toBeNull();
    expect(screen.queryByText("일시정지")).toBeNull();
    expect(screen.getByText("LIVE")).toBeDefined();
  });

  it("영상 영역 밖을 누른 뒤에는 Space를 가로채지 않는다", async () => {
    // given
    mediaServer();
    const { latest } = renderCard();
    await advance();
    latest().framesDecoded = 1;
    await advance(STATS_INTERVAL_MS);
    fireEvent.pointerDown(stage());
    fireEvent.pointerDown(document.body);

    // when
    const notPrevented = fireEvent.keyDown(document.body, {
      code: "Space",
      key: " ",
    });

    // then
    expect(notPrevented).toBe(true);
    expect(screen.queryByText("일시정지")).toBeNull();
  });

  it("재생 중에 일시정지를 누르면 멈추고 다시 누르면 재생한다", async () => {
    // given
    mediaServer();
    const { latest } = renderCard();
    await advance();
    latest().framesDecoded = 1;
    await advance(STATS_INTERVAL_MS);

    // when
    click(screen.getByRole("button", { name: "영상 일시정지" }));
    const pausedChip = screen.queryByText("일시정지");
    click(screen.getByRole("button", { name: "영상 재생" }));

    // then
    expect(pausedChip).not.toBeNull();
    expect(screen.getByRole("button", { name: "영상 일시정지" })).toBeDefined();
    expect(screen.getByText("LIVE")).toBeDefined();
  });

  it("브라우저가 WebRTC를 지원하지 않으면 재생할 수 없다고 알린다", async () => {
    // given
    // when
    render(<CameraStage camera="front" createPeerConnection={() => null} />);
    await advance();

    // then
    expect(videoStatus()).toBe("재생 불가");
    expect(
      screen.getByText("이 브라우저에서는 실시간 영상을 재생할 수 없습니다."),
    ).toBeDefined();
  });

  it("영상 안의 전체화면 버튼과 F 키로 영상 영역을 전체화면으로 연다", async () => {
    // given
    const requestFullscreen = vi.fn(() => Promise.resolve());
    HTMLElement.prototype.requestFullscreen = requestFullscreen;
    mediaServer();
    renderCard();
    await advance();
    const button = screen.getByRole("button", { name: "전체화면으로 보기" });

    // when
    click(button);
    fireEvent.pointerDown(stage());
    fireEvent.keyDown(document.body, { code: "KeyF", key: "f" });

    // then
    expect(stage().contains(button)).toBe(true);
    expect(requestFullscreen).toHaveBeenCalledTimes(2);
    expect(requestFullscreen.mock.contexts).toEqual([stage(), stage()]);
  });

  it("영상 영역을 더블클릭하면 전체화면으로 열고, 전체화면에서 다시 더블클릭하면 닫는다", async () => {
    // given
    const requestFullscreen = vi.fn(() => Promise.resolve());
    HTMLElement.prototype.requestFullscreen = requestFullscreen;
    const exitFullscreen = vi.fn(() => Promise.resolve());
    // jsdom에는 전체화면 상태가 없어 문서에 직접 붙인다.
    Object.defineProperty(document, "exitFullscreen", {
      value: exitFullscreen,
      configurable: true,
    });
    mediaServer();
    const { latest } = renderCard();
    await advance();
    latest().framesDecoded = 1;
    await advance(STATS_INTERVAL_MS);

    // when
    fireEvent.doubleClick(
      screen.getByLabelText("로봇 전방 카메라 실시간 영상"),
    );
    Object.defineProperty(document, "fullscreenElement", {
      value: stage(),
      configurable: true,
    });
    fireEvent.doubleClick(stage());

    // then
    expect(requestFullscreen.mock.contexts).toEqual([stage()]);
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it("영상 안 버튼을 빠르게 두 번 누른 것은 전체화면으로 바꾸지 않는다", async () => {
    // given
    const requestFullscreen = vi.fn(() => Promise.resolve());
    HTMLElement.prototype.requestFullscreen = requestFullscreen;
    mediaServer();
    const { latest } = renderCard();
    await advance();
    latest().framesDecoded = 1;
    await advance(STATS_INTERVAL_MS);

    // when
    fireEvent.doubleClick(
      screen.getByRole("button", { name: "영상 일시정지" }),
    );

    // then
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it("영상 영역이 사라지면 영상 연결과 트랙을 정리한다", async () => {
    // given
    mediaServer();
    const { latest, view } = renderCard();
    await advance();

    // when
    view.unmount();

    // then
    expect(latest().closed).toBe(true);
    expect(latest().track.stopped).toBe(true);
  });

  it("전방 영상은 받는 쪽 버퍼 목표를 1초로 올려 늦게 재생하고, 하단은 실시간(0)으로 둔다", async () => {
    // given
    mediaServer();
    const { latest } = renderCard();
    await advance();
    act(() => latest().emitTrack(fakeMediaStream()));
    const frontTarget = latest().receiver.jitterBufferTarget;
    cleanup();
    await advance();
    server.use(
      http.post(
        BOTTOM_WHEP_URL,
        () =>
          new HttpResponse("v=0 answer", {
            status: 201,
            headers: { Location: "/robot-bottom/whep/camera-delay" },
          }),
      ),
      http.delete("http://localhost:8889/robot-bottom/whep/camera-delay", () =>
        HttpResponse.text(""),
      ),
    );
    const bottom = createFakePeers();

    // when
    render(
      <CameraStage
        camera="bottom"
        createPeerConnection={bottom.createPeerConnection}
      />,
    );
    await advance();
    act(() => bottom.latest().emitTrack(fakeMediaStream()));

    // then
    expect(frontTarget).toBe(1_000);
    expect(bottom.latest().receiver.jitterBufferTarget).toBe(0);
  });

  it("영상 위에 카메라 이름을 소제목으로 보여 주고, 하단이면 하단 스트림에만 연결한다", async () => {
    // given
    let bottomRequests = 0;
    server.use(
      http.post(BOTTOM_WHEP_URL, () => {
        bottomRequests += 1;
        return new HttpResponse("v=0 answer", {
          status: 201,
          headers: { Location: "/robot-bottom/whep/camera-1" },
        });
      }),
      http.delete("http://localhost:8889/robot-bottom/whep/camera-1", () =>
        HttpResponse.text(""),
      ),
    );
    const fake = createFakePeers();

    // when
    render(
      <CameraStage
        camera="bottom"
        createPeerConnection={fake.createPeerConnection}
      />,
    );
    await advance();

    // then
    expect(bottomRequests).toBe(1);
    expect(fake.peers).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 3, name: "하단 카메라" }),
    ).toBeDefined();
    expect(screen.getByLabelText("로봇 하단 카메라 실시간 영상")).toBeDefined();
  });
});
