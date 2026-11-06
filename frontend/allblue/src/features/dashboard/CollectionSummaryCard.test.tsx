import { useQueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { invalidateCollections } from "../../api/collections";
import type { CollectionSummaryResponse } from "../../api/collections";
import { server } from "../../mocks/server";
import { renderWithProviders } from "../../test/render";
import CollectionSummaryCard from "./CollectionSummaryCard";

const SUMMARY_URL = `${import.meta.env.VITE_API_BASE_URL}/api/collections/summary`;

/** 종별 표의 행을 `[이름, 오늘, 이번 주]`로 읽는다. */
function tableRows() {
  return within(screen.getByRole("table"))
    .getAllByRole("row")
    .map((row) =>
      Array.from(row.querySelectorAll("th, td"), (cell) => cell.textContent),
    );
}

describe("CollectionSummaryCard", () => {
  it("오늘·이번 주 총계와 종별 수거량을 보여 준다", async () => {
    // given
    const summary: CollectionSummaryResponse = {
      today: { starfish: 84, sea_urchin: 44, total: 128 },
      this_week: { starfish: 1492, sea_urchin: 250, total: 1742 },
    };
    server.use(http.get(SUMMARY_URL, () => HttpResponse.json(summary)));

    // when
    renderWithProviders(<CollectionSummaryCard />);

    // then
    expect(await screen.findByRole("table")).toBeDefined();
    expect(
      screen.getByText("오늘 총 수거량").nextElementSibling?.textContent,
    ).toBe("128마리");
    expect(
      screen.getByText("이번 주 총 수거량").nextElementSibling?.textContent,
    ).toBe("1,742마리");
    expect(tableRows()).toEqual([
      ["종", "오늘", "이번 주"],
      ["불가사리", "84", "1,492"],
      ["성게", "44", "250"],
      ["합계", "128", "1,742"],
    ]);
  });

  it("새 수거로 합계가 늘면 배경 강조가 돌고, 처음 받을 때와 늘지 않을 때는 돌지 않는다", async () => {
    // given
    const user = userEvent.setup();
    const counts = (total: number) => ({
      starfish: total,
      sea_urchin: 0,
      total,
    });
    const responses = [3, 3, 4];
    server.use(
      http.get(SUMMARY_URL, () => {
        const total = responses.shift() ?? 4;
        return HttpResponse.json({
          today: counts(total),
          this_week: counts(total),
        });
      }),
    );
    /** SSE `collection` 이벤트가 하는 것처럼 수거 쿼리를 무효화한다. */
    function Refetch() {
      const queryClient = useQueryClient();
      return (
        <button
          type="button"
          onClick={() => invalidateCollections(queryClient)}
        >
          새 수거
        </button>
      );
    }
    const { container } = renderWithProviders(
      <>
        <CollectionSummaryCard />
        <Refetch />
      </>,
    );
    const highlight = () => container.querySelector(".animate-highlight-fade");
    await screen.findByRole("table");
    const afterFirstLoad = highlight();
    const refetch = screen.getByRole("button", { name: "새 수거" });

    // when
    await user.click(refetch);
    await waitFor(() => expect(responses).toHaveLength(1));
    const whenUnchanged = highlight();
    await user.click(refetch);

    // then
    expect(afterFirstLoad).toBeNull();
    expect(whenUnchanged).toBeNull();
    await waitFor(() => expect(highlight()).not.toBeNull());
  });

  it("수거가 없으면 0을 그대로 보여 준다", async () => {
    // given
    const empty = { starfish: 0, sea_urchin: 0, total: 0 };
    server.use(
      http.get(SUMMARY_URL, () =>
        HttpResponse.json({ today: empty, this_week: empty }),
      ),
    );

    // when
    renderWithProviders(<CollectionSummaryCard />);

    // then
    expect(await screen.findByRole("table")).toBeDefined();
    expect(tableRows().at(-1)).toEqual(["합계", "0", "0"]);
  });

  it("불러오는 동안 로딩 상태를 보여 준다", () => {
    // given
    // when
    renderWithProviders(<CollectionSummaryCard />);

    // then
    expect(screen.getByRole("status").textContent).toBe("불러오는 중...");
  });

  it("실패하면 서버 오류 내용 없이 안내를 보여 주고 다시 시도할 수 있다", async () => {
    // given
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get(SUMMARY_URL, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              {
                title: "Service Unavailable",
                status: 503,
                detail: "DB 점검 중",
              },
              { status: 503 },
            )
          : HttpResponse.json({
              today: { starfish: 1, sea_urchin: 0, total: 1 },
              this_week: { starfish: 1, sea_urchin: 0, total: 1 },
            });
      }),
    );
    renderWithProviders(<CollectionSummaryCard />);
    const alert = await screen.findByRole("alert");

    // when
    const message = alert.textContent;
    await user.click(screen.getByRole("button", { name: "다시 시도" }));

    // then
    expect(message).toContain("불러오지 못했습니다");
    expect(message).not.toContain("DB 점검 중");
    expect(message).not.toContain("HTTP 503");
    expect(await screen.findByRole("table")).toBeDefined();
  });
});
