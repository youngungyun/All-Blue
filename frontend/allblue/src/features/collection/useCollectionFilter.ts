import { parseAsStringLiteral, useQueryStates } from "nuqs";

const SORTS = ["time", "count"] as const;
const ORDERS = ["asc", "desc"] as const;
const SPECIES = ["all", "starfish", "sea_urchin"] as const;

/** 수거 기록 목록의 필터·정렬. URL 검색 파라미터에 저장해 새로고침·공유에도 남는다. */
export function useCollectionFilters() {
  return useQueryStates(
    {
      sort: parseAsStringLiteral(SORTS).withDefault("time"),
      order: parseAsStringLiteral(ORDERS).withDefault("desc"),
      species: parseAsStringLiteral(SPECIES).withDefault("all"),
    },
    { clearOnDefault: true },
  );
}
