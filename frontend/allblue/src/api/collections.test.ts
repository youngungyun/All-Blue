import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { fetchCollections, toSpecies } from "./collections";

const LIST_URL = `${import.meta.env.VITE_API_BASE_URL}/api/collections`;

describe("toSpecies", () => {
  it("대문자로 와도 소문자 종으로 맞추고 모르는 값은 null이다", () => {
    // given
    // when
    // then
    expect(toSpecies("SEA_URCHIN")).toBe("sea_urchin");
    expect(toSpecies("starfish")).toBe("starfish");
    expect(toSpecies("jellyfish")).toBeNull();
  });
});

describe("fetchCollections", () => {
  it("조건과 커서를 쿼리로 보내고, 없는 조건은 넣지 않는다", async () => {
    // given
    const queries: string[] = [];
    server.use(
      http.get(LIST_URL, ({ request }) => {
        queries.push(new URL(request.url).search);
        return HttpResponse.json({ items: [], next_cursor: null });
      }),
    );

    // when
    await fetchCollections({ order: "desc" }, null);
    await fetchCollections(
      {
        order: "asc",
        species: "sea_urchin",
        from: "2026-10-13T00:00:00.000+09:00",
        to: "2026-10-19T23:59:59.999+09:00",
      },
      "MTc2",
    );

    // then
    expect(queries[0]).toBe("?order=DESC&limit=10");
    expect(Object.fromEntries(new URLSearchParams(queries[1]))).toEqual({
      order: "ASC",
      limit: "10",
      species: "SEA_URCHIN",
      from: "2026-10-13T00:00:00.000+09:00",
      to: "2026-10-19T23:59:59.999+09:00",
      cursor: "MTc2",
    });
  });

  it("응답의 대문자 종을 소문자로 맞춘다", async () => {
    // given
    // when
    const page = await fetchCollections({ order: "desc" }, null);

    // then
    expect(page.items.map((item) => item.species)).toEqual([
      "starfish",
      "sea_urchin",
    ]);
  });
});
