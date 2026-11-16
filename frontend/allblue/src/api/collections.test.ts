import { QueryClient } from "@tanstack/react-query";
import type { InfiniteData } from "@tanstack/react-query";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import {
  collectionExportUrl,
  collectionKeys,
  fetchCollections,
  insertCollectionIntoLists,
  toSpecies,
} from "./collections";
import type {
  Collection,
  CollectionListParams,
  CollectionListResponse,
} from "./collections";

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

describe("collectionExportUrl", () => {
  it("목록과 같은 조건을 대문자 enum으로 붙이고, 개수와 커서는 넣지 않는다", () => {
    // given
    const params = {
      order: "asc" as const,
      species: "starfish" as const,
      from: "2026-10-13T00:00:00.000+09:00",
      to: "2026-10-19T23:59:59.999+09:00",
    };

    // when
    const url = new URL(collectionExportUrl(params), "http://localhost");

    // then
    expect(url.pathname).toBe("/api/collections/export");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      order: "ASC",
      species: "STARFISH",
      from: "2026-10-13T00:00:00.000+09:00",
      to: "2026-10-19T23:59:59.999+09:00",
    });
  });

  it("조건이 없으면 정렬만 붙인다", () => {
    // given
    // when
    const url = new URL(
      collectionExportUrl({ order: "desc" }),
      "http://localhost",
    );

    // then
    expect(url.search).toBe("?order=DESC");
  });
});

describe("insertCollectionIntoLists", () => {
  /** 목록 한 줄 */
  function row(id: number, collectedAt: string): Collection {
    return {
      id,
      event_id: `e${id}`,
      collected_at: collectedAt,
      species: "starfish",
      depth_m: 1,
    };
  }

  /** 첫 페이지에 10:00 기록 하나, 둘째 페이지에 09:00 기록 하나가 있는 캐시 */
  function cached(queryClient: QueryClient, params: CollectionListParams) {
    queryClient.setQueryData<InfiniteData<CollectionListResponse>>(
      collectionKeys.list(params),
      {
        pages: [
          {
            items: [row(2, "2026-10-19T10:00:00.000+09:00")],
            next_cursor: "c1",
          },
          {
            items: [row(1, "2026-10-19T09:00:00.000+09:00")],
            next_cursor: null,
          },
        ],
        pageParams: [null, "c1"],
      },
    );
  }

  /** 각 페이지의 id */
  function ids(queryClient: QueryClient, params: CollectionListParams) {
    return queryClient
      .getQueryData<InfiniteData<CollectionListResponse>>(
        collectionKeys.list(params),
      )
      ?.pages.map((page) => page.items.map((item) => item.id));
  }

  const NEW = row(3, "2026-10-19T10:30:00.000+09:00");

  it("최신순 목록의 첫 페이지 맨 앞에 넣고 다른 페이지와 커서는 그대로 둔다", () => {
    // given
    const queryClient = new QueryClient();
    cached(queryClient, { order: "desc" });

    // when
    insertCollectionIntoLists(queryClient, NEW);

    // then
    expect(ids(queryClient, { order: "desc" })).toEqual([[3, 2], [1]]);
    expect(
      queryClient.getQueryData<InfiniteData<CollectionListResponse>>(
        collectionKeys.list({ order: "desc" }),
      )?.pageParams,
    ).toEqual([null, "c1"]);
  });

  it("오래된순이거나 종·기간 조건에 맞지 않는 목록에는 넣지 않는다", () => {
    // given
    const queryClient = new QueryClient();
    const asc: CollectionListParams = { order: "asc" };
    const urchin: CollectionListParams = {
      order: "desc",
      species: "sea_urchin",
    };
    const past: CollectionListParams = {
      order: "desc",
      from: "2026-10-18T00:00:00.000+09:00",
      to: "2026-10-19T00:00:00.000+09:00",
    };
    const today: CollectionListParams = {
      order: "desc",
      species: "starfish",
      from: "2026-10-19T00:00:00.000+09:00",
      to: "2026-10-20T00:00:00.000+09:00",
    };
    for (const params of [asc, urchin, past, today]) {
      cached(queryClient, params);
    }

    // when
    insertCollectionIntoLists(queryClient, NEW);

    // then
    expect(ids(queryClient, asc)).toEqual([[2], [1]]);
    expect(ids(queryClient, urchin)).toEqual([[2], [1]]);
    expect(ids(queryClient, past)).toEqual([[2], [1]]);
    expect(ids(queryClient, today)).toEqual([[3, 2], [1]]);
  });

  it("이미 있는 id이거나 첫 줄보다 이른 시각이면 넣지 않는다", () => {
    // given
    const queryClient = new QueryClient();
    cached(queryClient, { order: "desc" });

    // when
    insertCollectionIntoLists(
      queryClient,
      row(1, "2026-10-19T10:30:00.000+09:00"),
    );
    insertCollectionIntoLists(
      queryClient,
      row(4, "2026-10-19T09:30:00.000+09:00"),
    );

    // then
    expect(ids(queryClient, { order: "desc" })).toEqual([[2], [1]]);
  });
});
