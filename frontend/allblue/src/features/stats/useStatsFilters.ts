import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { SORT_ORDERS, SPECIES, STATS_RANGES } from "../../api/collections";

const SPECIES_FILTERS = ["all", ...SPECIES] as const;

/** 종 필터. `"all"`이면 전체 종 */
export type SpeciesFilter = (typeof SPECIES_FILTERS)[number];

/** 수거 기록 표의 조건(기간, 종, 정렬) */
export type RecordsFilters = ReturnType<typeof useRecordsFilters>[0];

/*
 * 통계 화면 상태는 URL 검색 파라미터에 저장해 새로고침·공유에도 남는다.
 * 훅을 카드마다 나눈다. nuqs는 훅이 지정한 키만 감시하므로, 한 카드의 조건을 바꿔도 다른 카드는 다시 렌더되지 않는다.
 */

/** 수거 추이 기간(`range`) */
export function useTrendRange() {
  return useQueryStates(
    { range: parseAsStringLiteral(STATS_RANGES).withDefault("7d") },
    { clearOnDefault: true },
  );
}

/** 히트맵 기간과 종(`heatmapRange`, `heatmapSpecies`) */
export function useHeatmapFilters() {
  return useQueryStates(
    {
      heatmapRange: parseAsStringLiteral(STATS_RANGES).withDefault("7d"),
      heatmapSpecies: parseAsStringLiteral(SPECIES_FILTERS).withDefault("all"),
    },
    { clearOnDefault: true },
  );
}

/** 수거 기록 목록 조건. `from`, `to`는 `"yyyy-MM-dd"`(KST) */
export function useRecordsFilters() {
  return useQueryStates(
    {
      species: parseAsStringLiteral(SPECIES_FILTERS).withDefault("all"),
      order: parseAsStringLiteral(SORT_ORDERS).withDefault("desc"),
      from: parseAsString,
      to: parseAsString,
    },
    { clearOnDefault: true },
  );
}

/** 열려 있는 수거 기록 상세의 id(`collection`). 알림에서 바로 열 때도 쓴다. */
export function useCollectionParam() {
  return useQueryStates(
    { collection: parseAsInteger },
    { clearOnDefault: true },
  );
}
