import { http, HttpResponse } from "msw/http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { server } from "../mocks/server";
import { createFakePeers, fakeMediaStream } from "../test/fakePeerConnection";
import {
  CONNECT_IDLE_TIMEOUT_MS,
  DEAD_MS,
  openWhep,
  robotCamWhepUrl,
  scheduleWhenIdle,
  STALL_MS,
  STATS_INTERVAL_MS,
} from "./whep";
import type { ScheduleConnect, VideoStatus, WhepHandle } from "./whep";

const WHEP_URL = "http://localhost:8889/robot-front/whep";

/** 테스트마다 세션 주소를 다르게 한다. 앞 테스트가 닫으며 늦게 보낸 DELETE가 섞이지 않게 하려는 것이다. */
let sessionCount = 0;

/** 미디어 서버 응답을 정하고, 받은 요청을 기록한다. */
function mediaServer({ postStatus = 201 }: { postStatus?: number } = {}) {
  sessionCount += 1;
  const sessionPath = `/robot-front/whep/session-${sessionCount}`;
  const offers: { contentType: string | null; body: string }[] = [];
  let deletes = 0;
  server.use(
    http.post(WHEP_URL, async ({ request }) => {
      offers.push({
        contentType: request.headers.get("Content-Type"),
        body: await request.text(),
      });
      return postStatus === 201
        ? new HttpResponse("v=0 answer", {
            status: 201,
            headers: { Location: sessionPath },
          })
        : new HttpResponse("no stream", { status: postStatus });
    }),
    http.delete(`http://localhost:8889${sessionPath}`, () => {
      deletes += 1;
      return new HttpResponse(null, { status: 200 });
    }),
  );
  return { offers, deletes: () => deletes };
}

let handle: WhepHandle | null = null;

/** 첫 연결을 미루지 않는다. 연결 자체를 확인하는 테스트에서 쓴다. */
const connectNow: ScheduleConnect = (run) => {
  run();
  return () => {};
};

function open({
  scheduleConnect = connectNow,
  jitterBufferTargetMs,
}: {
  scheduleConnect?: ScheduleConnect;
  jitterBufferTargetMs?: number;
} = {}) {
  const fake = createFakePeers();
  const statuses: VideoStatus[] = [];
  const streams: (MediaStream | null)[] = [];
  handle = openWhep({
    url: WHEP_URL,
    onStatus: (status) => statuses.push(status),
    onStream: (stream) => streams.push(stream),
    jitterBufferTargetMs,
    createPeerConnection: fake.createPeerConnection,
    scheduleConnect,
  });
  return { ...fake, statuses, streams, handle };
}

/** 연결 시도(offer → POST → answer)가 끝나도록 미뤄 둔 작업을 모두 돌린다. */
async function settle() {
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(0);
}

describe("openWhep", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {
      // 실패 경로를 일부러 만드는 테스트가 많다.
    });
  });
  afterEach(async () => {
    handle?.close();
    handle = null;
    // 닫으며 보낸 세션 DELETE가 이 테스트의 핸들러에서 끝나도록 기다린다.
    await settle();
    vi.useRealTimers();
  });

  it("받기 전용으로 SDP offer를 보내고 answer를 적용한 뒤 첫 프레임에서 live가 된다", async () => {
    // given
    const media = mediaServer();
    const { latest, statuses } = open();
    await settle();

    // when
    latest().framesDecoded = 1;
    await vi.advanceTimersByTimeAsync(STATS_INTERVAL_MS);

    // then
    expect(latest().transceivers).toEqual([
      { kind: "video", direction: "recvonly" },
    ]);
    expect(media.offers).toEqual([
      { contentType: "application/sdp", body: "v=0 offer" },
    ]);
    expect(latest().remoteDescription).toEqual({
      type: "answer",
      sdp: "v=0 answer",
    });
    expect(statuses).toEqual(["connecting", "live"]);
  });

  it("영상 트랙이 오면 넘겨 주고 받는 쪽 버퍼 목표를 0으로 낮춘다", async () => {
    // given
    mediaServer();
    const { latest, streams } = open();
    await settle();
    const stream = fakeMediaStream();

    // when
    latest().emitTrack(stream);

    // then
    expect(streams).toEqual([stream]);
    expect(latest().receiver.jitterBufferTarget).toBe(0);
  });

  it("버퍼 목표 옵션을 주면 영상 트랙의 받는 쪽 버퍼를 그 값으로 둔다", async () => {
    // given
    mediaServer();
    const { latest } = open({ jitterBufferTargetMs: 1_000 });
    await settle();

    // when
    latest().emitTrack(fakeMediaStream());

    // then
    expect(latest().receiver.jitterBufferTarget).toBe(1_000);
  });

  it("새 프레임이 2초 넘게 없으면 영상 정지, 다시 들어오면 live로 돌아온다", async () => {
    // given
    mediaServer();
    const { latest, statuses } = open();
    await settle();
    latest().framesDecoded = 10;
    await vi.advanceTimersByTimeAsync(STATS_INTERVAL_MS);

    // when
    await vi.advanceTimersByTimeAsync(STALL_MS + STATS_INTERVAL_MS);
    const stalled = statuses.at(-1);
    latest().framesDecoded = 11;
    await vi.advanceTimersByTimeAsync(STATS_INTERVAL_MS);

    // then
    expect(stalled).toBe("stalled");
    expect(statuses.at(-1)).toBe("live");
  });

  it("프레임이 10초 넘게 없으면 연결을 정리하고 2초 뒤 다시 붙는다", async () => {
    // given
    const media = mediaServer();
    const { peers, latest, statuses, streams } = open();
    await settle();
    latest().framesDecoded = 5;
    await vi.advanceTimersByTimeAsync(STATS_INTERVAL_MS);

    // when
    await vi.advanceTimersByTimeAsync(DEAD_MS + STATS_INTERVAL_MS);
    const afterDead = { status: statuses.at(-1), peers: peers.length };
    await vi.advanceTimersByTimeAsync(2_000);
    await settle();

    // then
    expect(afterDead).toEqual({ status: "failed", peers: 1 });
    expect(peers[0].closed).toBe(true);
    expect(peers[0].track.stopped).toBe(true);
    expect(streams.at(-1)).toBeNull();
    expect(media.deletes()).toBe(1);
    expect(peers).toHaveLength(2);
    // 다시 붙는 동안에도 끊김을 유지한다(연결 중으로 돌아가지 않음).
    expect(statuses).toEqual(["connecting", "live", "stalled", "failed"]);
  });

  it("첫 프레임이 10초 안에 오지 않아도 다시 붙는다", async () => {
    // given
    mediaServer();
    const { statuses } = open();
    await settle();

    // when
    await vi.advanceTimersByTimeAsync(DEAD_MS + STATS_INTERVAL_MS);

    // then
    expect(statuses).toEqual(["connecting", "failed"]);
  });

  it("미디어 서버가 201이 아닌 응답을 주면 2·4·8초로 간격을 늘려 다시 시도한다", async () => {
    // given
    mediaServer({ postStatus: 404 });
    const { peers, statuses } = open();
    await settle();
    const attempts: number[] = [peers.length];

    // when
    for (const delay of [2_000, 4_000, 8_000]) {
      await vi.advanceTimersByTimeAsync(delay - 1);
      attempts.push(peers.length);
      await vi.advanceTimersByTimeAsync(1);
      await settle();
      attempts.push(peers.length);
    }

    // then
    expect(attempts).toEqual([1, 1, 2, 2, 3, 3, 4]);
    expect(statuses.at(-1)).toBe("failed");
  });

  it("재시도 간격은 10초를 넘지 않는다", async () => {
    // given
    mediaServer({ postStatus: 404 });
    const { peers } = open();
    await settle();
    for (const delay of [2_000, 4_000, 8_000]) {
      await vi.advanceTimersByTimeAsync(delay);
      await settle();
    }
    const before = peers.length;

    // when
    await vi.advanceTimersByTimeAsync(9_999);
    const beforeTen = peers.length;
    await vi.advanceTimersByTimeAsync(1);
    await settle();
    await vi.advanceTimersByTimeAsync(10_000);
    await settle();

    // then
    expect(beforeTen).toBe(before);
    expect(peers.length).toBe(before + 2);
  });

  it("연결 상태가 failed가 되면 바로 실패로 보고 다시 붙을 준비를 한다", async () => {
    // given
    mediaServer();
    const { latest, statuses } = open();
    await settle();

    // when
    latest().setConnectionState("failed");

    // then
    expect(statuses.at(-1)).toBe("failed");
    expect(latest().closed).toBe(true);
  });

  it("disconnected가 3초 안에 돌아오면 연결을 유지한다", async () => {
    // given
    mediaServer();
    const { latest, statuses } = open();
    await settle();
    latest().framesDecoded = 1;
    await vi.advanceTimersByTimeAsync(STATS_INTERVAL_MS);

    // when
    latest().setConnectionState("disconnected");
    latest().framesDecoded = 2;
    await vi.advanceTimersByTimeAsync(1_000);
    latest().setConnectionState("connected");
    await vi.advanceTimersByTimeAsync(5_000);

    // then
    expect(statuses).not.toContain("failed");
    expect(latest().closed).toBe(false);
  });

  it("실패 상태에서 네트워크가 돌아오면 재시도 대기를 건너뛰고 바로 붙는다", async () => {
    // given
    mediaServer({ postStatus: 404 });
    const { peers } = open();
    await settle();

    // when
    window.dispatchEvent(new Event("online"));
    await settle();

    // then
    expect(peers).toHaveLength(2);
  });

  it("연결 중이면 네트워크가 돌아와도 다시 시작하지 않는다", async () => {
    // given
    mediaServer();
    const { peers } = open();
    await settle();

    // when
    window.dispatchEvent(new Event("online"));
    await settle();

    // then
    expect(peers).toHaveLength(1);
  });

  it("close하면 트랙을 멈추고 연결과 세션을 닫으며, 이후 다시 붙지 않는다", async () => {
    // given
    const media = mediaServer();
    const { peers, latest, handle: opened } = open();
    await settle();

    // when
    opened.close();
    await vi.advanceTimersByTimeAsync(60_000);

    // then
    expect(latest().closed).toBe(true);
    expect(latest().track.stopped).toBe(true);
    expect(media.deletes()).toBe(1);
    expect(peers).toHaveLength(1);
  });

  it("응답이 오기 전에 close하면 늦게 온 answer를 적용하지 않는다", async () => {
    // given
    mediaServer();
    const { latest, handle: opened } = open();

    // when
    opened.close();
    await settle();

    // then
    expect(latest().remoteDescription).toBeNull();
  });

  it("브라우저가 WebRTC를 지원하지 않으면 unsupported로 두고 다시 붙지 않는다", async () => {
    // given
    const statuses: VideoStatus[] = [];
    handle = openWhep({
      url: WHEP_URL,
      onStatus: (status) => statuses.push(status),
      onStream: () => {},
      createPeerConnection: () => null,
    });

    // when
    await vi.advanceTimersByTimeAsync(60_000);

    // then
    expect(statuses).toEqual(["unsupported"]);
  });

  it("예약한 시점이 오기 전에는 연결을 만들지 않고, 시점이 오면 연결한다", async () => {
    // given
    const media = mediaServer();
    let run: () => void = () => {};
    const { peers } = open({
      scheduleConnect: (scheduled) => {
        run = scheduled;
        return () => {};
      },
    });
    await settle();
    const peersBeforeRun = peers.length;

    // when
    run();
    await settle();

    // then
    expect(peersBeforeRun).toBe(0);
    expect(peers).toHaveLength(1);
    expect(media.offers).toHaveLength(1);
  });

  it("예약한 시점이 오기 전에 close하면 예약을 취소한다", () => {
    // given
    mediaServer();
    const cancel = vi.fn();
    const { handle: opened } = open({ scheduleConnect: () => cancel });

    // when
    opened.close();

    // then
    expect(cancel).toHaveBeenCalledOnce();
  });
});

describe("scheduleWhenIdle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("requestIdleCallback이 있으면 제한 시간과 함께 예약하고, 취소하면 예약을 지운다", () => {
    // given
    const requestIdle = vi.fn<typeof requestIdleCallback>(() => 7);
    const cancelIdle = vi.fn();
    vi.stubGlobal("requestIdleCallback", requestIdle);
    vi.stubGlobal("cancelIdleCallback", cancelIdle);
    const run = vi.fn();

    // when
    const cancel = scheduleWhenIdle(run);
    cancel();

    // then
    expect(requestIdle).toHaveBeenCalledWith(run, {
      timeout: CONNECT_IDLE_TIMEOUT_MS,
    });
    expect(cancelIdle).toHaveBeenCalledWith(7);
    expect(run).not.toHaveBeenCalled();
  });

  it("requestIdleCallback이 없으면 다음 태스크로 미룬다", () => {
    // given
    vi.stubGlobal("requestIdleCallback", undefined);
    const run = vi.fn();

    // when
    scheduleWhenIdle(run);
    const calledAtOnce = run.mock.calls.length;
    vi.advanceTimersByTime(0);

    // then
    expect(calledAtOnce).toBe(0);
    expect(run).toHaveBeenCalledOnce();
  });

  it("requestIdleCallback이 없어도 취소하면 부르지 않는다", () => {
    // given
    vi.stubGlobal("requestIdleCallback", undefined);
    const run = vi.fn();

    // when
    const cancel = scheduleWhenIdle(run);
    cancel();
    vi.advanceTimersByTime(0);

    // then
    expect(run).not.toHaveBeenCalled();
  });
});

describe("robotCamWhepUrl", () => {
  it("미디어 서버 주소 뒤에 카메라별 기본 경로(전방 robot-front, 하단 robot-bottom)를 붙인다", () => {
    // given
    // when
    // then
    expect(robotCamWhepUrl("front", "https://all-blue.duckdns.org/", "")).toBe(
      "https://all-blue.duckdns.org/robot-front/whep",
    );
    expect(robotCamWhepUrl("front", "http://localhost:8889", "")).toBe(
      WHEP_URL,
    );
    expect(robotCamWhepUrl("bottom", "http://localhost:8889", "")).toBe(
      "http://localhost:8889/robot-bottom/whep",
    );
  });

  it("카메라를 생략하면 전방 카메라 주소를 돌려준다", () => {
    // given
    // when
    // then
    expect(robotCamWhepUrl(undefined, "http://localhost:8889", "")).toBe(
      WHEP_URL,
    );
  });

  it("스트림 경로를 주면 그 경로를 쓰고, 앞뒤 /는 지운다", () => {
    // given
    // when
    // then
    expect(
      robotCamWhepUrl(
        "front",
        "https://all-blue.duckdns.org",
        "/robot-front-dev/",
      ),
    ).toBe("https://all-blue.duckdns.org/robot-front-dev/whep");
    expect(
      robotCamWhepUrl(
        "bottom",
        "https://all-blue.duckdns.org",
        "/robot-bottom-dev/",
      ),
    ).toBe("https://all-blue.duckdns.org/robot-bottom-dev/whep");
  });

  it("주소가 없으면 null을 돌려준다", () => {
    // given
    // when
    // then
    expect(robotCamWhepUrl("front", "")).toBeNull();
  });
});
