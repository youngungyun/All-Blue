import { useQueryClient } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { invalidateConnectionHistory } from "../../api/connections";
import { server } from "../../mocks/server";
import { emitStreamNotice } from "../../realtime/streamNotices";
import { renderWithProviders } from "../../test/render";
import AdminPage from "./AdminPage";

const BASE = import.meta.env.VITE_API_BASE_URL;

/** 지표 이름(dt) 옆의 값(dd) 글자 */
function metric(name: string): string | null {
  return screen.getByText(name).nextElementSibling?.textContent ?? null;
}

/** 타임라인 툴팁의 줄별 글자 */
function tooltipLines(tooltip: HTMLElement): (string | null)[] {
  return Array.from(
    tooltip.querySelectorAll("span"),
    (line) => line.textContent,
  );
}

/** 시계를 멈춘다. 타임라인 창이 밀리지 않아 양 끝 눈금 수가 흔들리지 않는다. 타이머는 그대로 돈다. */
function freezeClock() {
  vi.useFakeTimers({ toFake: ["Date"] });
}

describe("AdminPage", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("연결 상태 요약 지표 4개를 보여 준다", async () => {
    // given
    // when
    renderWithProviders(<AdminPage />);

    // then
    await screen.findByText("가동률");
    expect(metric("가동률")).toBe("96.7%");
    expect(metric("끊김 횟수")).toBe("1회");
    expect(metric("평균 / 최대 끊김 시간")).toBe("43분/43분");
    expect(metric("마지막 끊김")).toContain("10-19 05:13:03");
  });

  it("지금 끊겨 있으면 끊긴 지 얼마나 됐는지를, 기록이 없으면 -를 보여 준다", async () => {
    // given
    server.use(
      http.get(`${BASE}/api/connections/summary`, () =>
        HttpResponse.json({
          uptime_ratio: null,
          disconnect_count: 0,
          avg_disconnect_ms: 0,
          max_disconnect_ms: 0,
          last_disconnect: {
            started_at: "2026-10-19T00:13:03.000+09:00",
            ongoing: true,
          },
        }),
      ),
    );

    // when
    renderWithProviders(<AdminPage />);

    // then
    await screen.findByText("가동률");
    expect(metric("마지막 끊김")).toMatch(/째$/);
    expect(screen.queryByText("끊김 중")).toBeNull();
    expect(metric("가동률")).toBe("-");
    expect(metric("평균 / 최대 끊김 시간")).toBe("-");
  });

  it("연결 이벤트가 오면 카드 배경 강조가 돌고, 이벤트 없이 값만 다시 받을 때는 돌지 않는다", async () => {
    // given
    const user = userEvent.setup();
    const body = (count: number) => ({
      uptime_ratio: 0.9,
      disconnect_count: count,
      avg_disconnect_ms: 1000,
      max_disconnect_ms: 1000,
      last_disconnect: null,
    });
    let count = 1;
    server.use(
      http.get(`${BASE}/api/connections/summary`, () =>
        HttpResponse.json(body(count)),
      ),
    );
    /** 화면에 다시 들어올 때처럼 이벤트 없이 요약을 다시 받는다. */
    function Refetch() {
      const queryClient = useQueryClient();
      return (
        <button
          type="button"
          onClick={() => invalidateConnectionHistory(queryClient)}
        >
          다시 받기
        </button>
      );
    }
    renderWithProviders(
      <>
        <AdminPage />
        <Refetch />
      </>,
    );
    await screen.findByText("가동률");
    const highlight = () =>
      screen
        .getByRole("heading", { name: "연결 상태 요약" })
        .closest("section")
        ?.querySelector(".animate-highlight-fade") ?? null;
    const afterLoad = highlight();

    // when
    count = 2;
    await user.click(screen.getByRole("button", { name: "다시 받기" }));
    await waitFor(() => expect(metric("끊김 횟수")).toBe("2회"));
    const afterRefetch = highlight();
    act(() =>
      emitStreamNotice({
        type: "connection",
        event: {
          state: "disconnected",
          changed_at: "2026-10-19T10:32:20.000+09:00",
        },
      }),
    );

    // then
    expect(afterLoad).toBeNull();
    expect(afterRefetch).toBeNull();
    expect(highlight()).not.toBeNull();
  });

  it("상태가 이어진 구간을 최신순으로, 상태·지속 시간·기간 순서로 보여 준다", async () => {
    // given
    // when
    renderWithProviders(<AdminPage />);

    // then
    const table = await screen.findByRole("table", {
      name: "연결 상태 이력(최신순)",
    });
    const rows = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((row) =>
        Array.from(row.querySelectorAll("td"), (cell) => cell.textContent),
      );
    expect(rows).toEqual([
      ["정상", "4시간 35분", "10-19 05:56:15 ~ 진행 중"],
      ["끊김", "43분 12초", "10-19 05:13:03 ~ 10-19 05:56:15"],
      ["정상", "41분 3초", "10-19 04:32:00 ~ 10-19 05:13:03"],
    ]);
    expect(
      screen.getByLabelText(
        "끊김 · 10-19 05:13:03 ~ 10-19 05:56:15 · 43분 12초",
      ),
    ).toBeDefined();
  });

  it("이력 표는 보는 중에 연결 이벤트로 생긴 구간만 강조하고, 이벤트 없이 다시 받아 생긴 구간은 강조하지 않는다", async () => {
    // given: 다시 받으면 05:56:15부터의 정상 구간이 끝나고 06:10:00부터 끊김 구간이 생긴다.
    const user = userEvent.setup();
    let changed = false;
    server.use(
      http.get(`${BASE}/api/connections/timeline`, () =>
        HttpResponse.json({
          window_start: "2026-10-19T04:32:00.000+09:00",
          window_end: "2026-10-19T10:32:00.000+09:00",
          segments: [
            {
              state: "NORMAL",
              start: "2026-10-19T04:32:00.000+09:00",
              end: "2026-10-19T05:56:15.000+09:00",
            },
            changed
              ? {
                  state: "NORMAL",
                  start: "2026-10-19T05:56:15.000+09:00",
                  end: "2026-10-19T06:10:00.000+09:00",
                }
              : {
                  state: "NORMAL",
                  start: "2026-10-19T05:56:15.000+09:00",
                  end: null,
                },
            ...(changed
              ? [
                  {
                    state: "DISCONNECTED",
                    start: "2026-10-19T06:10:00.000+09:00",
                    end: null,
                  },
                ]
              : []),
          ],
        }),
      ),
    );
    /** 화면에 다시 들어올 때처럼 이벤트 없이 타임라인을 다시 받는다. */
    function Refetch() {
      const queryClient = useQueryClient();
      return (
        <button
          type="button"
          onClick={() => invalidateConnectionHistory(queryClient)}
        >
          다시 받기
        </button>
      );
    }
    renderWithProviders(
      <>
        <AdminPage />
        <Refetch />
      </>,
    );
    const table = await screen.findByRole("table", {
      name: "연결 상태 이력(최신순)",
    });
    /** 강조된 줄의 기간 칸 글자 */
    const highlighted = () =>
      Array.from(
        table.querySelectorAll("tr.animate-highlight-fade"),
        (row) => row.lastElementChild?.textContent,
      );

    // when
    changed = true;
    await user.click(screen.getByRole("button", { name: "다시 받기" }));
    await within(table).findByText("10-19 06:10:00");
    const afterRefetch = highlighted();
    act(() =>
      emitStreamNotice({
        type: "connection",
        event: {
          state: "disconnected",
          changed_at: "2026-10-19T06:10:00.000+09:00",
        },
      }),
    );

    // then
    expect(afterRefetch).toEqual([]);
    expect(highlighted()).toEqual(["10-19 06:10:00 ~ 진행 중"]);
  });

  it("타임라인 구간을 꾹 누르면 상태와 기간을 툴팁으로 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    const bar = await screen.findByLabelText(
      "끊김 · 10-19 05:13:03 ~ 10-19 05:56:15 · 43분 12초",
    );

    // when
    await user.pointer({ keys: "[TouchA>]", target: bar });

    // then
    expect(tooltipLines(await screen.findByRole("tooltip"))).toEqual([
      "끊김",
      "10-19 05:13:03 ~ 10-19 05:56:15",
      "43분 12초",
    ]);
  });

  it("진행 중인 구간의 툴팁은 끝 시각 대신 진행 중과 지속 시간을 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    const bar = await screen.findByLabelText(
      "정상 · 10-19 05:56:15 ~ 진행 중 · 4시간 35분",
    );

    // when
    await user.pointer({ keys: "[TouchA>]", target: bar });

    // then
    expect(tooltipLines(await screen.findByRole("tooltip"))).toEqual([
      "정상",
      "10-19 05:56:15 ~ 진행 중",
      "4시간 35분",
    ]);
  });

  it("확대 버튼을 누르면 대화상자가 열리고 닫기로 닫힌다", async () => {
    // given
    freezeClock();
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);

    // when
    await user.click(
      await screen.findByRole("button", { name: "확대해서 보기" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "연결 상태 타임라인",
    });
    const ticks = within(dialog).getAllByText(/^\d{2}:\d{2}$/);
    await user.click(within(dialog).getByRole("button", { name: "닫기" }));

    // then
    expect(ticks).toHaveLength(36);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("확대 대화상자에서 표시 범위를 바꾸면 눈금 간격이 바뀐다", async () => {
    // given
    freezeClock();
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    await user.click(
      await screen.findByRole("button", { name: "확대해서 보기" }),
    );
    const dialog = await screen.findByRole("dialog");
    const ticks = () => within(dialog).getAllByText(/^\d{2}:\d{2}$/).length;
    const range = within(dialog).getByRole("radiogroup", { name: "표시 범위" });

    // when
    const oneHour = ticks();
    await user.click(within(range).getByRole("radio", { name: "10분" }));

    // then
    expect(oneHour).toBe(36);
    expect(
      within(range)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual(["1시간", "10분"]);
    expect(ticks()).toBe(361);
  });

  it("대화상자 안의 구간을 눌러도 닫히지 않는다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);

    // when
    await user.click(
      await screen.findByRole("button", { name: "확대해서 보기" }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByLabelText(
        "끊김 · 10-19 05:13:03 ~ 10-19 05:56:15 · 43분 12초",
      ),
    );

    // then
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(dialog.textContent).toContain(
      "좌우로 스크롤하고, 구간에 마우스를 올리거나 꾹 누르면",
    );
  });

  it("타임라인 구간을 눌러도 확대 대화상자가 열리지 않는다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    const bar = await screen.findByLabelText(
      "끊김 · 10-19 05:13:03 ~ 10-19 05:56:15 · 43분 12초",
    );

    // when
    await user.click(bar);

    // then
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("연결 기록이 없으면 빈 상태를 보여 준다", async () => {
    // given
    server.use(
      http.get(`${BASE}/api/connections/timeline`, () =>
        HttpResponse.json({
          window_start: "2026-10-19T04:32:00.000+09:00",
          window_end: "2026-10-19T10:32:00.000+09:00",
          segments: [],
        }),
      ),
    );

    // when
    renderWithProviders(<AdminPage />);

    // then
    expect(
      await screen.findByText("최근 6시간 동안 연결 기록이 없습니다."),
    ).toBeDefined();
  });

  it("타임라인을 불러오지 못하면 서버 오류 내용 없이 안내를 보여 준다", async () => {
    // given
    server.use(
      http.get(`${BASE}/api/connections/timeline`, () =>
        HttpResponse.json(
          { title: "Internal Server Error", status: 500, detail: "DB 오류" },
          { status: 500 },
        ),
      ),
    );

    // when
    renderWithProviders(<AdminPage />);

    // then
    expect(await screen.findByText("불러오지 못했습니다")).toBeDefined();
    expect(screen.queryByText(/DB 오류/)).toBeNull();
    expect(screen.queryByText(/HTTP 500/)).toBeNull();
  });

  it("리플레이 슬라이더로 옮기면 그 시각의 수심과 RC 명령을 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    const slider = await screen.findByRole("slider", { name: "재생 위치" });
    expect(metric("수심")).toBe("1.2 m");
    expect(metric("RC 명령")).toBe("전진");

    // when
    slider.focus();
    await user.keyboard("{ArrowRight>10/}");
    const middle = [metric("수심"), metric("RC 명령")];
    await user.keyboard("{End}");

    // then
    expect(middle).toEqual(["-", "RC 신호 없음"]);
    expect(slider.getAttribute("aria-valuetext")).toBe("10:00:20");
    expect(metric("수심")).toBe("3.5 m");
    expect(metric("RC 명령")).toBe("상승");
  });

  it("리플레이에서 마지막 샘플보다 3초 넘게 지난 시각은 데이터 없음으로 보여 준다", async () => {
    // given: 기본 응답은 10초 간격 샘플이다(10:00:00, 10:00:10, 10:00:20).
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    const slider = await screen.findByRole("slider", { name: "재생 위치" });

    // when: 3초까지는 마지막 샘플을 보여 준다.
    slider.focus();
    await user.keyboard("{ArrowRight>3/}");
    const withinGap = [
      slider.getAttribute("aria-valuetext"),
      metric("수심"),
      metric("RC 명령"),
      screen.queryByText("데이터 없음"),
    ];
    await user.keyboard("{ArrowRight}");

    // then
    expect(withinGap).toEqual(["10:00:03", "1.2 m", "전진", null]);
    expect(slider.getAttribute("aria-valuetext")).toBe("10:00:04 데이터 없음");
    expect(screen.getByText("데이터 없음")).toBeDefined();
    expect(metric("수심")).toBe("-");
    expect(metric("RC 명령")).toBe("-");
  });

  it("리플레이 재생 막대에 데이터가 없는 구간을 빗금으로 표시한다", async () => {
    // given: 기본 응답은 10초 간격 샘플이라(10:00:00~10:00:20) 샘플 + 3초부터 다음 샘플까지 두 구간이 빈다.
    // when
    renderWithProviders(<AdminPage />);
    await screen.findByRole("slider", { name: "재생 위치" });

    // then
    const gaps = screen
      .getAllByTestId("replay-gap")
      .map((gap) => [gap.style.left, gap.style.width]);
    expect(gaps).toEqual([
      ["15%", "35%"],
      ["65%", "35%"],
    ]);
  });

  it("리플레이 막대를 오른쪽 버튼으로 눌러도 재생 위치가 움직이지 않는다", async () => {
    // given
    renderWithProviders(<AdminPage />);
    const slider = await screen.findByRole("slider", { name: "재생 위치" });
    const track = slider.parentElement?.parentElement;
    if (!track) {
      throw new Error("슬라이더 막대가 없습니다.");
    }
    // jsdom은 레이아웃이 없어 막대 크기를 직접 준다. 오른쪽 끝을 누른 것으로 한다.
    track.getBoundingClientRect = () => new DOMRect(0, 0, 100, 20);

    // when
    fireEvent.pointerDown(track, { button: 2, clientX: 100, pointerId: 1 });

    // then
    expect(slider.getAttribute("aria-valuetext")).toBe("10:00:00");
  });

  it("재생 버튼을 누르면 일시정지 버튼으로 바뀐다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);

    // when
    await user.click(await screen.findByRole("button", { name: "재생" }));

    // then
    expect(screen.getByRole("button", { name: "일시정지" })).toBeDefined();
  });

  it("리플레이 영역을 누른 뒤 Space를 누르면 재생과 정지가 바뀐다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    const slider = await screen.findByRole("slider", { name: "재생 위치" });

    // when
    await user.click(screen.getByText("수심"));
    await user.keyboard(" ");
    const afterFirst = screen.queryByRole("button", { name: "일시정지" });
    slider.focus();
    await user.keyboard(" ");

    // then
    expect(afterFirst).not.toBeNull();
    expect(screen.getByRole("button", { name: "재생" })).toBeDefined();
  });

  it("리플레이 영역 밖에서 누른 Space는 재생하지 않는다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    await screen.findByRole("slider", { name: "재생 위치" });

    // when
    await user.click(screen.getByText("연결 상태 요약"));
    await user.keyboard(" ");

    // then
    expect(screen.getByRole("button", { name: "재생" })).toBeDefined();
  });

  it("최근 1시간 샘플이 없으면 빈 상태를 보여 준다", async () => {
    // given
    server.use(
      http.get(`${BASE}/api/robots/replay`, () =>
        HttpResponse.json({
          from: "2026-10-19T09:35:00.000+09:00",
          to: "2026-10-19T10:35:00.000+09:00",
          samples: [],
        }),
      ),
    );

    // when
    renderWithProviders(<AdminPage />);

    // then
    expect(
      await screen.findByText("최근 1시간 동안 받은 로봇 상태가 없습니다."),
    ).toBeDefined();
  });
});
