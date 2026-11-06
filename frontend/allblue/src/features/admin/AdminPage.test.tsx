import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { renderWithProviders } from "../../test/render";
import AdminPage from "./AdminPage";

const BASE = import.meta.env.VITE_API_BASE_URL;

/** 지표 이름(dt) 옆의 값(dd) 글자 */
function metric(name: string): string | null {
  return screen.getByText(name).nextElementSibling?.textContent ?? null;
}

describe("AdminPage", () => {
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

  it("지금 끊겨 있으면 끊김 중 배지를, 기록이 없으면 -를 보여 준다", async () => {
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
    expect(await screen.findByText("끊김 중")).toBeDefined();
    expect(metric("가동률")).toBe("-");
    expect(metric("평균 / 최대 끊김 시간")).toBe("-");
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
      ["끊김", "43분", "10-19 05:13:03 ~ 10-19 05:56:15"],
      ["정상", "41분", "10-19 04:32:00 ~ 10-19 05:13:03"],
    ]);
    expect(
      screen.getByLabelText("끊김 · 10-19 05:13:03 ~ 10-19 05:56:15"),
    ).toBeDefined();
  });

  it("타임라인 구간을 꾹 누르면 상태와 기간을 툴팁으로 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />);
    const bar = await screen.findByLabelText(
      "끊김 · 10-19 05:13:03 ~ 10-19 05:56:15",
    );

    // when
    await user.pointer({ keys: "[TouchA>]", target: bar });

    // then
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "끊김 · 10-19 05:13:03 ~ 10-19 05:56:15",
    );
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

  it("타임라인을 불러오지 못하면 ProblemDetails를 보여 준다", async () => {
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
    expect((await screen.findByText(/DB 오류/)).textContent).toContain(
      "HTTP 500",
    );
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
