import { act, cleanup, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { server } from "../../mocks/server";
import { createFakePeers } from "../../test/fakePeerConnection";
import CameraCard from "./CameraCard";

const MEDIA_BASE = "http://localhost:8889";

/** 카메라별 WHEP 요청 수를 센다. */
function mediaServer() {
  const requests: string[] = [];
  for (const camera of ["front", "bottom"]) {
    const sessionPath = `/robot-${camera}/whep/camera-1`;
    server.use(
      http.post(`${MEDIA_BASE}/robot-${camera}/whep`, () => {
        requests.push(camera);
        return new HttpResponse("v=0 answer", {
          status: 201,
          headers: { Location: sessionPath },
        });
      }),
      http.delete(`${MEDIA_BASE}${sessionPath}`, () => HttpResponse.text("")),
    );
  }
  return requests;
}

describe("CameraCard", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", (run: () => void) => {
      run();
      return 0;
    });
    vi.stubGlobal("cancelIdleCallback", () => {});
  });
  afterEach(async () => {
    cleanup();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("카메라 선택 버튼 없이 한 카드 안에 전방, 하단 영상을 위아래로 두고 둘 다 연결한다", async () => {
    // given
    const requests = mediaServer();
    const fake = createFakePeers();

    // when
    render(<CameraCard createPeerConnection={fake.createPeerConnection} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    // then
    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent),
    ).toEqual(["카메라 실시간 스트리밍", "전방 카메라", "하단 카메라"]);
    expect(screen.queryByRole("radio")).toBeNull();
    const videos = screen
      .getAllByLabelText(/카메라 실시간 영상$/)
      .map((video) => video.getAttribute("aria-label"));
    expect(videos).toEqual([
      "로봇 전방 카메라 실시간 영상",
      "로봇 하단 카메라 실시간 영상",
    ]);
    expect(requests.toSorted()).toEqual(["bottom", "front"]);
    expect(fake.peers).toHaveLength(2);
  });
});
