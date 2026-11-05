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

/** 통계 화면 상태 전체 */
export type StatsFilters = ReturnType<typeof useStatsFilters>[0];

/** 수거 기록 표의 조건(기간, 종, 정렬) */
export type RecordsFilters = Pick<
  StatsFilters,
  "species" | "order" | "from" | "to"
>;

/**
 * 통계 화면 상태. URL 검색 파라미터에 저장해 새로고침·공유에도 남는다.
 *
 * - `range`: 추이 기간 / `heatmapRange`, `heatmapSpecies`: 히트맵 기간과 종
 * - `from`, `to`(`"yyyy-MM-dd"`, KST), `species`, `order`: 수거 기록 목록 조건
 * - `collection`: 열려 있는 수거 기록 상세의 id(알림에서 바로 열 때도 쓴다)
 */
export function useStatsFilters() {
  return useQueryStates(
    {
      range: parseAsStringLiteral(STATS_RANGES).withDefault("7d"),
      heatmapRange: parseAsStringLiteral(STATS_RANGES).withDefault("7d"),
      heatmapSpecies: parseAsStringLiteral(SPECIES_FILTERS).withDefault("all"),
      species: parseAsStringLiteral(SPECIES_FILTERS).withDefault("all"),
      order: parseAsStringLiteral(SORT_ORDERS).withDefault("desc"),
      from: parseAsString,
      to: parseAsString,
      collection: parseAsInteger,
    },
    { clearOnDefault: true },
  );
}
