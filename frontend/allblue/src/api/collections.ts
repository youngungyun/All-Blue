import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { apiGet, apiUrl } from "./client";

/** 수거 종 값 목록 */
export const SPECIES = ["starfish", "sea_urchin"] as const;

/**
 * 수거 종.
 *
 * @see docs/communication_spec.md "3-4. 수거 기록 목록"
 */
export type Species = (typeof SPECIES)[number];

/** 통계 기간 값 목록 */
export const STATS_RANGES = ["7d", "30d"] as const;

/** 통계 기간. @see docs/communication_spec.md "3-7. 수거 추이" */
export type StatsRange = (typeof STATS_RANGES)[number];

/** 정렬 방향 값 목록 */
export const SORT_ORDERS = ["asc", "desc"] as const;

/** 정렬 방향. 기준은 수거 시각이다. */
export type SortOrder = (typeof SORT_ORDERS)[number];

/**
 * 서버가 보낸 종 문자열을 `Species`로 맞춘다.
 * 명세는 소문자지만 백엔드 목록·상세 응답은 대문자(`"STARFISH"`)로 온다.
 *
 * @returns 모르는 값이면 null
 */
export function toSpecies(raw: unknown): Species | null {
  if (typeof raw !== "string") {
    return null;
  }
  const lower = raw.toLowerCase();
  return SPECIES.find((species) => species === lower) ?? null;
}

/** 기간 하나의 종별 수거 수 */
export type SpeciesCount = {
  starfish: number;
  sea_urchin: number;
  total: number;
};

/**
 * `GET /api/collections/summary` 응답.
 *
 * @see docs/communication_spec.md "3-3. 수거 요약"
 */
export type CollectionSummaryResponse = {
  /** 오늘(KST 00:00부터) */
  today: SpeciesCount;
  /** 이번 주(KST 월요일 00:00부터) */
  this_week: SpeciesCount;
};

/**
 * 수거 기록 한 건(목록).
 *
 * @see docs/communication_spec.md "3-4. 수거 기록 목록"
 */
export type Collection = {
  id: number;
  event_id: string;
  /** 수거 시각 (ISO 8601, KST 오프셋) */
  collected_at: string;
  species: Species;
  /** 수거 수심(m). 센서 이상이면 null */
  depth_m: number | null;
};

/** 수거 기록 목록 한 페이지 */
export type CollectionListResponse = {
  items: Collection[];
  /** 다음 페이지 커서. 마지막 페이지면 null */
  next_cursor: string | null;
};

/** 수거 기록 목록 조건. 바뀌면 첫 페이지부터 다시 받는다. */
export type CollectionListParams = {
  /** 수거 시각 범위 시작(ISO 8601, KST 오프셋). 없으면 처음부터 */
  from?: string;
  /** 수거 시각 범위 끝(ISO 8601, KST 오프셋). 없으면 지금까지 */
  to?: string;
  /** 없으면 전체 종 */
  species?: Species;
  order: SortOrder;
};

/**
 * `GET /api/collections/{id}` 응답.
 *
 * @see docs/communication_spec.md "3-5. 수거 기록 상세"
 */
export type CollectionDetail = Collection & {
  /** 서버 수신 시각 (ISO 8601, KST 오프셋) */
  received_at: string;
  /** 전방 카메라 수거 이미지 주소. 이미지가 아직 없으면 null */
  front_image_url: string | null;
  /** 하단 카메라 수거 이미지 주소. 이미지가 아직 없으면 null. 전방 이미지와 따로 도착하므로 한쪽만 있을 수 있다. */
  bottom_image_url: string | null;
};

/**
 * `GET /api/collections/trend` 응답.
 *
 * @see docs/communication_spec.md "3-7. 수거 추이"
 */
export type CollectionTrendResponse = {
  range: StatsRange;
  /** 날짜 오름차순. 기록이 없는 날도 0으로 들어 있다. */
  days: ({ date: string } & SpeciesCount)[];
};

/**
 * `GET /api/collections/heatmap` 응답.
 *
 * @see docs/communication_spec.md "3-8. 수거 히트맵"
 */
export type CollectionHeatmapResponse = {
  range: StatsRange;
  /** 날짜 오름차순. `counts`는 0~23시, 아직 지나지 않은 시간대는 null */
  rows: { date: string; counts: (number | null)[] }[];
};

/** 목록 한 페이지 크기 */
export const COLLECTION_PAGE_SIZE = 10;

/**
 * 수거 기록 쿼리 key 팩토리. 요약·목록·상세·추이·히트맵이 모두 `all` 아래에 있어서
 * SSE `collection` 이벤트가 오면 `all` 하나로 무효화한다.
 */
export const collectionKeys = {
  all: ["collections"] as const,
  summary: () => [...collectionKeys.all, "summary"] as const,
  list: (params: CollectionListParams) =>
    [...collectionKeys.all, "list", params] as const,
  detail: (id: number) => [...collectionKeys.all, "detail", id] as const,
  trend: (range: StatsRange) =>
    [...collectionKeys.all, "trend", range] as const,
  heatmap: (range: StatsRange, species: Species | null) =>
    [...collectionKeys.all, "heatmap", range, species] as const,
};

/**
 * SSE로 받은 새 수거를 이미 받아 둔 목록 캐시의 첫 페이지 맨 앞에 넣는다.
 *
 * 목록은 REST를 다시 받아야 새 줄이 보여서 토스트·카드 강조보다 늦게 바뀐다. 이벤트에 줄 하나에 필요한 값이 다 있으므로
 * 먼저 넣어 바로 보여 주고, 뒤따르는 `invalidateCollections`가 다시 받은 결과로 맞춘다(페이지 크기, 커서).
 * 그래서 반드시 `invalidateCollections`보다 먼저 부른다. 나중에 부르면 다시 받기 전 캐시를 덮어 무효화가 소용없어진다.
 *
 * 순서가 확실한 경우에만 넣는다. 그 밖에는 넣지 않고 다시 받기에 맡긴다.
 * - 최신순(`desc`)이고, 종·기간 조건에 맞고, 첫 페이지 첫 줄보다 늦거나 같은 시각일 때
 * - 이미 있는 id면 넣지 않는다(재연결 등으로 같은 이벤트가 두 번 와도 줄은 하나)
 */
export function insertCollectionIntoLists(
  queryClient: QueryClient,
  item: Collection,
) {
  const collectedMs = Date.parse(item.collected_at);
  const lists = queryClient
    .getQueryCache()
    .findAll({ queryKey: [...collectionKeys.all, "list"] });
  for (const query of lists) {
    const params = query.queryKey[2] as CollectionListParams;
    if (
      params.order !== "desc" ||
      (params.species !== undefined && params.species !== item.species) ||
      (params.from !== undefined && collectedMs < Date.parse(params.from)) ||
      (params.to !== undefined && collectedMs >= Date.parse(params.to))
    ) {
      continue;
    }
    queryClient.setQueryData<InfiniteData<CollectionListResponse>>(
      query.queryKey,
      (data) => {
        const first = data?.pages[0];
        if (
          !data ||
          !first ||
          data.pages.some((page) =>
            page.items.some((existing) => existing.id === item.id),
          )
        ) {
          return data;
        }
        const newest = first.items[0];
        if (newest && Date.parse(newest.collected_at) > collectedMs) {
          return data;
        }
        return {
          ...data,
          pages: [
            { ...first, items: [item, ...first.items] },
            ...data.pages.slice(1),
          ],
        };
      },
    );
  }
}

/**
 * 수거 기록 관련 쿼리(요약, 목록, 상세, 추이, 히트맵)를 모두 무효화해 화면에 있는 것은 다시 받게 한다.
 * SSE `collection` 이벤트와 재연결 때 쓴다.
 */
export function invalidateCollections(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: collectionKeys.all });
}

/** 서버 응답의 종을 소문자로 맞춘다. 모르는 종이면 그 기록을 버리지 않고 오류로 알린다. */
function normalizeCollection<T extends { species: unknown }>(
  item: T,
): T & { species: Species } {
  const species = toSpecies(item.species);
  if (species === null) {
    throw new Error(`알 수 없는 종입니다: ${String(item.species)}`);
  }
  return { ...item, species };
}

/**
 * 오늘·이번 주 수거 요약을 가져온다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export function fetchCollectionSummary(
  signal?: AbortSignal,
): Promise<CollectionSummaryResponse> {
  return apiGet<CollectionSummaryResponse>("/api/collections/summary", signal);
}

/**
 * 목록 조회와 CSV 내보내기가 같이 쓰는 조건 쿼리. 없는 조건은 넣지 않는다.
 * 백엔드 enum(SortOrder, Species)은 대문자만 받는다. 명세는 소문자다.
 */
function collectionFilterQuery(params: CollectionListParams): URLSearchParams {
  const query = new URLSearchParams({ order: params.order.toUpperCase() });
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.species) query.set("species", params.species.toUpperCase());
  return query;
}

/**
 * 조건에 맞는 수거 기록 전체를 CSV로 내려받는 주소. JSON 클라이언트를 거치지 않고 다운로드 링크로 쓴다.
 * 백엔드가 `Content-Disposition: attachment`로 파일 이름(`collections-yyyyMMdd-HHmmss.csv`)을 정한다.
 *
 * @see docs/communication_spec.md "3-6. 수거 기록 CSV 내보내기"
 */
export function collectionExportUrl(params: CollectionListParams): string {
  return apiUrl(
    `/api/collections/export?${collectionFilterQuery(params).toString()}`,
  );
}

/**
 * 수거 기록 한 페이지를 가져온다.
 *
 * @param cursor 이전 페이지의 `next_cursor`. null이면 첫 페이지
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export async function fetchCollections(
  params: CollectionListParams,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<CollectionListResponse> {
  const query = collectionFilterQuery(params);
  query.set("limit", String(COLLECTION_PAGE_SIZE));
  if (cursor) query.set("cursor", cursor);
  const page = await apiGet<CollectionListResponse>(
    `/api/collections?${query.toString()}`,
    signal,
  );
  return { ...page, items: page.items.map(normalizeCollection) };
}

/**
 * 수거 기록 상세를 가져온다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때(없는 기록이면 404)
 */
export async function fetchCollectionDetail(
  id: number,
  signal?: AbortSignal,
): Promise<CollectionDetail> {
  const detail = await apiGet<CollectionDetail>(
    `/api/collections/${id}`,
    signal,
  );
  return normalizeCollection(detail);
}

/**
 * 날짜별 수거 추이를 가져온다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export function fetchCollectionTrend(
  range: StatsRange,
  signal?: AbortSignal,
): Promise<CollectionTrendResponse> {
  return apiGet<CollectionTrendResponse>(
    `/api/collections/trend?range=${range}`,
    signal,
  );
}

/**
 * 날짜 × 시간대 수거 히트맵을 가져온다.
 *
 * @param species null이면 전체 종
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export function fetchCollectionHeatmap(
  range: StatsRange,
  species: Species | null,
  signal?: AbortSignal,
): Promise<CollectionHeatmapResponse> {
  const query = new URLSearchParams({ range });
  // 백엔드 enum(Species)은 대문자만 받는다.
  if (species) query.set("species", species.toUpperCase());
  return apiGet<CollectionHeatmapResponse>(
    `/api/collections/heatmap?${query.toString()}`,
    signal,
  );
}

/** 수거 요약 쿼리. 새 수거는 SSE `collection` 이벤트의 무효화로 다시 받는다. */
export function useCollectionSummary() {
  return useQuery({
    queryKey: collectionKeys.summary(),
    queryFn: ({ signal }) => fetchCollectionSummary(signal),
  });
}

/** 수거 기록 목록. `next_cursor`를 해석하지 않고 그대로 다음 페이지 요청에 넘긴다. */
export function useCollections(params: CollectionListParams) {
  return useInfiniteQuery({
    queryKey: collectionKeys.list(params),
    queryFn: ({ pageParam, signal }) =>
      fetchCollections(params, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next_cursor,
    // 조건이 바뀌면 새 결과가 올 때까지 이전 결과를 보여 준다. 표가 로딩으로 바뀌며 높이가 줄어 화면이 튀지 않게 한다.
    placeholderData: keepPreviousData,
  });
}

/** 수거 기록 상세. id가 null이면 부르지 않는다. */
export function useCollectionDetail(id: number | null) {
  return useQuery({
    queryKey: collectionKeys.detail(id ?? -1),
    queryFn: ({ signal }) => fetchCollectionDetail(id ?? -1, signal),
    enabled: id !== null,
  });
}

/** 수거 추이 쿼리 */
export function useCollectionTrend(range: StatsRange) {
  return useQuery({
    queryKey: collectionKeys.trend(range),
    queryFn: ({ signal }) => fetchCollectionTrend(range, signal),
  });
}

/** 수거 히트맵 쿼리 */
export function useCollectionHeatmap(
  range: StatsRange,
  species: Species | null,
) {
  return useQuery({
    queryKey: collectionKeys.heatmap(range, species),
    queryFn: ({ signal }) => fetchCollectionHeatmap(range, species, signal),
  });
}
