import { useQueryClient } from "@tanstack/react-query";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { invalidateCollections } from "../../api/collections";
import type { Species } from "../../api/collections";
import { server } from "../../mocks/server";
import { emitStreamNotice } from "../../realtime/streamNotices";
import { useNotificationStore } from "../../stores/notificationStore";
import { renderWithProviders } from "../../test/render";
import { kstDateDaysAgo } from "../../lib/time";
import StatsPage from "./StatsPage";

const BASE = import.meta.env.VITE_API_BASE_URL;

/** SSE `collection` 이벤트 본문 */
function collectionEvent(species: Species) {
  return {
    id: 1,
    event_id: "e1",
    collected_at: "2026-10-19T10:32:20.000+09:00",
    species,
    depth_m: null,
  };
}

/** 수거 기록 표의 행을 셀 글자 배열로 읽는다(머리글 제외). */
function recordRows() {
  const table = screen.getAllByRole("table").at(-1);
  if (!table) {
    throw new Error("표가 없습니다.");
  }
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      Array.from(row.querySelectorAll("td"), (cell) => cell.textContent),
    );
}

/** 커서에 따라 두 페이지를 돌려주는 목록 응답 */
function twoPages(cursors: (string | null)[]) {
  server.use(
    http.get(`${BASE}/api/collections`, ({ request }) => {
      const cursor = new URL(request.url).searchParams.get("cursor");
      cursors.push(cursor);
      return HttpResponse.json(
        cursor === null
          ? {
              items: [
                {
                  id: 2,
                  event_id: "e2",
                  collected_at: "2026-10-19T10:00:00.000+09:00",
                  species: "STARFISH",
                  depth_m: 1,
                },
              ],
              next_cursor: "c1",
            }
          : {
              items: [
                {
                  id: 1,
                  event_id: "e1",
                  collected_at: "2026-10-18T10:00:00.000+09:00",
                  species: "SEA_URCHIN",
                  depth_m: 2,
                },
              ],
              next_cursor: null,
            },
      );
    }),
  );
}

describe("StatsPage", () => {
  it("추이 합계, 히트맵 칸, 수거 기록을 보여 준다", async () => {
    // given
    // when
    renderWithProviders(<StatsPage />, { route: "/" });

    // then
    expect(
      await screen.findByText("기간 합계 11마리 (불가사리 8, 성게 3)"),
    ).toBeDefined();
    expect(await screen.findByLabelText("10-15 9시 · 4건")).toBeDefined();
    expect(
      screen.getByLabelText("10-21 14시 · 아직 지나지 않음"),
    ).toBeDefined();
    await screen.findByText("2026-10-19 09:35:00");
    expect(recordRows()).toEqual([
      ["2026-10-19 09:35:00", "불가사리", "2.4 m"],
      ["2026-10-19 09:30:00", "성게", "-"],
    ]);
  });

  it("다음을 누르면 다음 커서로 받고, 이전으로 돌아오면 다시 부르지 않는다", async () => {
    // given
    const user = userEvent.setup();
    const cursors: (string | null)[] = [];
    twoPages(cursors);
    renderWithProviders(<StatsPage />, { route: "/" });
    await screen.findByText("2026-10-19 10:00:00");

    // when
    await user.click(screen.getByRole("button", { name: "다음" }));
    await screen.findByText("2026-10-18 10:00:00");
    const lastPageNextDisabled = screen
      .getByRole("button", { name: "다음" })
      .hasAttribute("disabled");
    await user.click(screen.getByRole("button", { name: "이전" }));

    // then
    expect(await screen.findByText("2026-10-19 10:00:00")).toBeDefined();
    expect(lastPageNextDisabled).toBe(true);
    expect(cursors).toEqual([null, "c1"]);
  });

  it("종 필터를 바꾸면 그 종으로 첫 페이지부터 다시 받는다", async () => {
    // given
    const user = userEvent.setup();
    const species: (string | null)[] = [];
    server.use(
      http.get(`${BASE}/api/collections`, ({ request }) => {
        species.push(new URL(request.url).searchParams.get("species"));
        return HttpResponse.json({ items: [], next_cursor: null });
      }),
    );
    renderWithProviders(<StatsPage />, { route: "/" });
    await screen.findByText("조건에 맞는 수거 기록이 없습니다.");

    // when
    await user.click(
      within(screen.getByRole("radiogroup", { name: "종류" })).getByRole(
        "radio",
        { name: "성게" },
      ),
    );

    // then
    await screen.findByText("조건에 맞는 수거 기록이 없습니다.");
    expect(species).toEqual([null, "SEA_URCHIN"]);
  });

  it("URL의 기간을 버튼에 보여 주고 KST 하루 경계로 요청한다", async () => {
    // given
    const queries: URLSearchParams[] = [];
    server.use(
      http.get(`${BASE}/api/collections`, ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ items: [], next_cursor: null });
      }),
    );

    // when
    renderWithProviders(<StatsPage />, {
      route: "/?from=2026-10-13&to=2026-10-19",
    });

    // then
    await screen.findByText("조건에 맞는 수거 기록이 없습니다.");
    expect(
      screen.getByRole("button", { name: "기간 2026-10-13 ~ 2026-10-19" }),
    ).toBeDefined();
    expect(queries[0]?.get("from")).toBe("2026-10-13T00:00:00.000+09:00");
    expect(queries[0]?.get("to")).toBe("2026-10-19T23:59:59.999+09:00");
  });

  it("히트맵 기간을 30일로 바꾸면 30일로 다시 받고 요일별로 합쳐 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    const ranges: (string | null)[] = [];
    const nine = (count: number) =>
      Array.from({ length: 24 }, (_, hour) => (hour === 9 ? count : 0));
    server.use(
      http.get(`${BASE}/api/collections/heatmap`, ({ request }) => {
        const range = new URL(request.url).searchParams.get("range");
        ranges.push(range);
        // 10-19와 10-26은 월요일이다.
        return HttpResponse.json(
          range === "30d"
            ? {
                range: "30d",
                rows: [
                  { date: "2026-10-19", counts: nine(3) },
                  { date: "2026-10-26", counts: nine(2) },
                ],
              }
            : { range: "7d", rows: [{ date: "2026-10-19", counts: nine(3) }] },
        );
      }),
    );
    renderWithProviders(<StatsPage />, { route: "/" });
    await screen.findByLabelText("10-19 9시 · 3건");

    // when
    await user.click(
      within(screen.getByRole("radiogroup", { name: "히트맵 기간" })).getByRole(
        "radio",
        { name: "30일" },
      ),
    );

    // then
    expect(
      await screen.findByLabelText("월요일 9시 · 5건 (최근 30일 합계)"),
    ).toBeDefined();
    expect(ranges).toEqual(["7d", "30d"]);
  });

  it("히트맵 칸을 꾹 누르면 값을 툴팁으로 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<StatsPage />, { route: "/" });
    const cell = await screen.findByLabelText("10-15 9시 · 4건");

    // when
    await user.pointer({ keys: "[TouchA>]", target: cell });

    // then
    const tooltip = await screen.findByRole("tooltip");
    expect(within(tooltip).getByText("10-15 9시")).toBeDefined();
    expect(within(tooltip).getByText("4건")).toBeDefined();
  });

  it("내보낼 기록이 없을 때 비활성 링크를 꾹 누르면 이유를 툴팁으로 알린다", async () => {
    // given
    const user = userEvent.setup();
    server.use(
      http.get(`${BASE}/api/collections`, () =>
        HttpResponse.json({ items: [], next_cursor: null }),
      ),
    );
    renderWithProviders(<StatsPage />, { route: "/" });
    await screen.findByText("조건에 맞는 수거 기록이 없습니다.");

    // when
    await user.pointer({
      keys: "[TouchA>]",
      target: screen.getByRole("link", { name: "CSV 내보내기" }),
    });

    // then
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "내보낼 기록이 없습니다.",
    );
  });

  it("수거 이벤트가 오면 추이 강조가 돌고, 기간을 바꾸거나 이벤트 없이 다시 받을 때는 돌지 않는다", async () => {
    // given
    const user = userEvent.setup();
    const day = (total: number) => ({
      date: "2026-10-19",
      starfish: total,
      sea_urchin: 0,
      total,
    });
    let week = 3;
    server.use(
      http.get(`${BASE}/api/collections/trend`, ({ request }) => {
        const range = new URL(request.url).searchParams.get("range");
        return HttpResponse.json({
          range,
          days: [day(range === "30d" ? 50 : week)],
        });
      }),
    );
    function Refetch() {
      const queryClient = useQueryClient();
      return (
        <button
          type="button"
          onClick={() => invalidateCollections(queryClient)}
        >
          다시 받기
        </button>
      );
    }
    renderWithProviders(
      <>
        <StatsPage />
        <Refetch />
      </>,
      { route: "/" },
    );
    const highlight = () =>
      screen
        .getByRole("heading", { name: "수거 추이" })
        .closest("section")
        ?.querySelector(".animate-highlight-fade") ?? null;
    const trendRange = (name: string) =>
      within(screen.getByRole("radiogroup", { name: "추이 기간" })).getByRole(
        "radio",
        { name },
      );
    await screen.findByText("기간 합계 3마리 (불가사리 3, 성게 0)");
    const afterLoad = highlight();

    // when
    await user.click(trendRange("30일"));
    await screen.findByText("기간 합계 50마리 (불가사리 50, 성게 0)");
    const afterRange = highlight();
    await user.click(trendRange("7일"));
    await screen.findByText("기간 합계 3마리 (불가사리 3, 성게 0)");
    const afterRangeBack = highlight();
    week = 4;
    await user.click(screen.getByRole("button", { name: "다시 받기" }));
    await screen.findByText("기간 합계 4마리 (불가사리 4, 성게 0)");
    const afterRefetch = highlight();
    act(() =>
      emitStreamNotice({
        type: "collection",
        event: collectionEvent("starfish"),
      }),
    );

    // then
    expect(afterLoad).toBeNull();
    expect(afterRange).toBeNull();
    expect(afterRangeBack).toBeNull();
    expect(afterRefetch).toBeNull();
    expect(highlight()).not.toBeNull();
  });

  it("히트맵은 지금 고른 종의 수거 이벤트에만 강조가 돈다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<StatsPage />, { route: "/" });
    const highlight = () =>
      screen
        .getByRole("heading", { name: "시간대별 수거 히트맵" })
        .closest("section")
        ?.querySelector(".animate-highlight-fade") ?? null;
    await screen.findByLabelText("10-15 9시 · 4건");
    await user.click(
      within(screen.getByRole("radiogroup", { name: "히트맵 종" })).getByRole(
        "radio",
        { name: "불가사리" },
      ),
    );

    // when
    act(() =>
      emitStreamNotice({
        type: "collection",
        event: collectionEvent("sea_urchin"),
      }),
    );
    const afterOtherSpecies = highlight();
    act(() =>
      emitStreamNotice({
        type: "collection",
        event: collectionEvent("starfish"),
      }),
    );

    // then
    expect(afterOtherSpecies).toBeNull();
    expect(highlight()).not.toBeNull();
  });

  it("CSV 내보내기 링크는 지금 고른 조건으로 내려받는다", async () => {
    // given
    // when
    renderWithProviders(<StatsPage />, {
      route: "/?from=2026-10-13&to=2026-10-19&species=sea_urchin&order=asc",
    });

    // then
    const link = await screen.findByRole("link", { name: "CSV 내보내기" });
    const url = new URL(link.getAttribute("href") ?? "", "http://localhost");
    expect(url.pathname).toBe("/api/collections/export");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      order: "ASC",
      species: "SEA_URCHIN",
      from: "2026-10-13T00:00:00.000+09:00",
      to: "2026-10-19T23:59:59.999+09:00",
    });
  });

  it("조건에 맞는 기록이 없으면 CSV 내보내기를 막고 이유를 툴팁으로 알린다", async () => {
    // given
    const user = userEvent.setup();
    server.use(
      http.get(`${BASE}/api/collections`, () =>
        HttpResponse.json({ items: [], next_cursor: null }),
      ),
    );
    renderWithProviders(<StatsPage />, { route: "/" });
    await screen.findByText("조건에 맞는 수거 기록이 없습니다.");
    const link = screen.getByRole("link", { name: "CSV 내보내기" });

    // when
    await user.hover(link);

    // then
    expect(link.getAttribute("aria-disabled")).toBe("true");
    expect(link.hasAttribute("href")).toBe(false);
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "내보낼 기록이 없습니다.",
    );
  });

  it("조건을 바꾸면 새 결과가 올 때까지 이전 행을 그대로 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(`${BASE}/api/collections`, async ({ request }) => {
        if (new URL(request.url).searchParams.has("from")) {
          await gate;
          return HttpResponse.json({ items: [], next_cursor: null });
        }
        return HttpResponse.json({
          items: [
            {
              id: 1,
              event_id: "e1",
              collected_at: "2026-10-19T10:00:00.000+09:00",
              species: "STARFISH",
              depth_m: 1,
            },
          ],
          next_cursor: null,
        });
      }),
    );
    renderWithProviders(<StatsPage />, { route: "/" });
    await screen.findByText("2026-10-19 10:00:00");

    // when
    await user.click(
      within(screen.getByRole("group", { name: "빠른 기간" })).getByRole(
        "button",
        { name: "오늘" },
      ),
    );
    const whileLoading = {
      oldRow: screen.queryByText("2026-10-19 10:00:00") !== null,
      skeleton: screen.queryByText("불러오는 중...") !== null,
    };
    release();

    // then
    expect(whileLoading).toEqual({ oldRow: true, skeleton: false });
    expect(
      await screen.findByText("조건에 맞는 수거 기록이 없습니다."),
    ).toBeDefined();
  });

  it("날짜 선택기의 초기화는 기간만 지우고 종류·정렬 조건은 그대로 둔다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<StatsPage />, {
      route: "/?from=2026-10-13&to=2026-10-19&species=sea_urchin&order=asc",
    });
    await user.click(
      await screen.findByRole("button", {
        name: "기간 2026-10-13 ~ 2026-10-19",
      }),
    );

    // when
    await user.click(screen.getByRole("button", { name: "기간 초기화" }));

    // then
    expect(
      await screen.findByRole("button", { name: "기간 기간 선택" }),
    ).toBeDefined();
    const species = within(screen.getByRole("radiogroup", { name: "종류" }));
    expect(
      species.getByRole("radio", { name: "성게" }).getAttribute("aria-checked"),
    ).toBe("true");
    const order = within(screen.getByRole("radiogroup", { name: "정렬" }));
    expect(
      order
        .getByRole("radio", { name: "오래된순" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("빠른 기간 버튼은 오늘(KST)까지의 기간을 고르고 누른 버튼을 표시한다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<StatsPage />, { route: "/" });
    const quick = await screen.findByRole("group", { name: "빠른 기간" });

    // when
    await user.click(within(quick).getByRole("button", { name: "1주" }));

    // then
    const today = kstDateDaysAgo(0);
    expect(
      screen.getByRole("button", {
        name: `기간 ${kstDateDaysAgo(6)} ~ ${today}`,
      }),
    ).toBeDefined();
    expect(
      within(quick)
        .getByRole("button", { name: "1주" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      within(quick)
        .getByRole("button", { name: "오늘" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("URL의 collection으로 상세를 바로 열고 전방·하단 카메라 수거 이미지를 함께 보여 준다", async () => {
    // given
    // when
    renderWithProviders(<StatsPage />, { route: "/?collection=1523" });

    // then
    const dialog = await screen.findByRole("dialog", {
      name: "수거 당시 이미지",
    });
    const front = await within(dialog).findByRole("img", {
      name: "2026-10-19 09:35:00에 수거한 불가사리 (전방 카메라)",
    });
    const bottom = await within(dialog).findByRole("img", {
      name: "2026-10-19 09:35:00에 수거한 불가사리 (하단 카메라)",
    });
    expect(front.getAttribute("src")).toBe(
      "https://example.com/collections/1523_front.jpg",
    );
    expect(bottom.getAttribute("src")).toBe(
      "https://example.com/collections/1523_bottom.jpg",
    );
  });

  it("한쪽 카메라 이미지만 있으면 없는 쪽만 이미지가 아직 없다고 알린다", async () => {
    // given
    server.use(
      http.get(`${BASE}/api/collections/1523`, () =>
        HttpResponse.json({
          id: 1523,
          event_id: "a1c9e2f0-0000-4000-8000-000000000002",
          collected_at: "2026-10-19T09:35:00.000+09:00",
          received_at: "2026-10-19T09:35:00.180+09:00",
          species: "starfish",
          depth_m: 2.35,
          front_image_url: "https://example.com/collections/1523_front.jpg",
          bottom_image_url: null,
        }),
      ),
    );

    // when
    renderWithProviders(<StatsPage />, { route: "/?collection=1523" });

    // then
    const dialog = await screen.findByRole("dialog", {
      name: "수거 당시 이미지",
    });
    expect(
      await within(dialog).findByRole("img", {
        name: "2026-10-19 09:35:00에 수거한 불가사리 (전방 카메라)",
      }),
    ).toBeDefined();
    expect(within(dialog).getAllByRole("img")).toHaveLength(1);
    expect(within(dialog).getAllByText("이미지가 아직 없습니다.")).toHaveLength(
      1,
    );
  });

  it("상세 대화상자는 어떤 기록인지 보이지 않는 설명으로 함께 알린다", async () => {
    // given
    // when
    renderWithProviders(<StatsPage />, { route: "/?collection=1523" });

    // then
    expect(
      await screen.findByRole("dialog", {
        name: "수거 당시 이미지",
        description:
          "2026-10-19 09:35:00에 수거한 불가사리의 수거 기록과 당시 이미지입니다.",
      }),
    ).toBeDefined();
  });

  it("확인하지 않은 수거 줄은 신규 표시만 붙이고, 들어오기 전에 생긴 기록이라 배경은 강조하지 않는다", async () => {
    // given: 1523번만 헤더 알림에서 아직 확인하지 않았다(화면에 들어오기 전에 생긴 수거).
    useNotificationStore.getState().add({
      id: 1523,
      species: "starfish",
      collectedAt: "2026-10-19T09:35:00.000+09:00",
    });

    // when
    renderWithProviders(<StatsPage />, { route: "/" });
    const newCell = (await screen.findByText("2026-10-19 09:35:00")).closest(
      "td",
    );
    const oldCell = screen.getByText("2026-10-19 09:30:00").closest("td");

    // then
    expect(within(newCell as HTMLElement).getByText("신규")).toBeDefined();
    expect(newCell?.closest("tr")?.className).not.toContain(
      "animate-highlight-fade",
    );
    expect(within(oldCell as HTMLElement).queryByText("신규")).toBeNull();
  });

  it("모두 확인을 누르면 신규 표시가 모두 사라지고, 확인할 것이 없으면 누를 수 없다", async () => {
    // given
    const user = userEvent.setup();
    useNotificationStore.getState().add({
      id: 1523,
      species: "starfish",
      collectedAt: "2026-10-19T09:35:00.000+09:00",
    });
    renderWithProviders(<StatsPage />, { route: "/" });
    await screen.findByText("신규");
    const button = screen.getByRole("button", { name: "모두 확인" });
    const enabledBefore = !(button as HTMLButtonElement).disabled;

    // when
    await user.click(button);

    // then
    expect(enabledBefore).toBe(true);
    expect(screen.queryByText("신규")).toBeNull();
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(
      useNotificationStore.getState().items.every((item) => item.read),
    ).toBe(true);
  });

  it("보는 중에 수거 이벤트로 들어온 줄만 배경을 잠시 강조했다가 돌아오게 한다", async () => {
    // given
    renderWithProviders(<StatsPage />, { route: "/" });
    const newCell = (await screen.findByText("2026-10-19 09:35:00")).closest(
      "td",
    );
    const oldCell = screen.getByText("2026-10-19 09:30:00").closest("td");

    // when
    act(() =>
      emitStreamNotice({
        type: "collection",
        event: {
          id: 1523,
          event_id: "e1523",
          collected_at: "2026-10-19T09:35:00.000+09:00",
          species: "starfish",
          depth_m: null,
        },
      }),
    );

    // then
    // 배경은 계속 칠하지 않고, 칸마다 한 번만 도는 강조 애니메이션으로 준다(jsdom에는 애니메이션이 없어 클래스로 확인한다).
    const newRow = newCell?.closest("tr");
    expect(newRow?.className).not.toContain("bg-accent-subtle");
    expect(newRow?.className).toContain("[&>td]:animate-highlight-fade");
    expect(oldCell?.closest("tr")?.className).not.toContain(
      "animate-highlight-fade",
    );
  });

  it("기록 줄을 누르면 상세가 열리고 닫기로 닫힌다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<StatsPage />, { route: "/" });

    // when
    // 첫 칸은 버튼의 ::after가 덮는다. jsdom에는 배치가 없어 버튼을 직접 누른다.
    await user.click(
      await screen.findByRole("button", {
        name: "2026-10-19 09:35:00 불가사리 상세 보기",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "닫기" }));

    // then
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("첫 칸이 아닌 칸(수심)을 눌러도 그 기록의 상세가 열린다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<StatsPage />, { route: "/" });
    const depthCell = (await screen.findByText("2.4 m")).closest("td");
    const cover = depthCell?.querySelector("button");
    if (!cover) {
      throw new Error("수심 칸에 덮개 버튼이 없습니다.");
    }

    // when
    await user.click(cover);

    // then
    expect(
      await screen.findByRole("dialog", {
        description:
          "2026-10-19 09:35:00에 수거한 불가사리의 수거 기록과 당시 이미지입니다.",
      }),
    ).toBeDefined();
  });

  it("목록을 불러오지 못하면 서버 오류 내용 없이 안내를 보여 준다", async () => {
    // given
    server.use(
      http.get(`${BASE}/api/collections`, () =>
        HttpResponse.json(
          {
            title: "Bad Request",
            status: 400,
            detail: "기간이 잘못되었습니다.",
          },
          { status: 400 },
        ),
      ),
    );

    // when
    renderWithProviders(<StatsPage />, { route: "/" });

    // then
    expect(await screen.findByText("불러오지 못했습니다")).toBeDefined();
    expect(screen.queryByText(/기간이 잘못되었습니다/)).toBeNull();
    expect(screen.queryByText(/HTTP 400/)).toBeNull();
  });
});
