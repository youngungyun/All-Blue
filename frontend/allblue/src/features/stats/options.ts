import type { SpeciesFilter } from "./useStatsFilters";

/** 통계 기간 선택지 */
export const RANGE_OPTIONS = [
  { value: "7d", label: "7일" },
  { value: "30d", label: "30일" },
] as const;

/** 종 필터 선택지 */
export const SPECIES_OPTIONS: readonly {
  value: SpeciesFilter;
  label: string;
}[] = [
  { value: "all", label: "전체" },
  { value: "starfish", label: "불가사리" },
  { value: "sea_urchin", label: "성게" },
];

/** 정렬 선택지. 기준은 수거 시각이다. */
export const ORDER_OPTIONS = [
  { value: "desc", label: "최신순" },
  { value: "asc", label: "오래된순" },
] as const;
