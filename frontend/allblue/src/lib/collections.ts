import type { SpeciesCount } from "../api/collections";

/**
 * 날짜별 종별 수거 수를 한 기간의 합계로 더한다.
 *
 * @returns 기록이 없으면 모두 0
 */
export function sumSpeciesCounts(days: readonly SpeciesCount[]): SpeciesCount {
  return days.reduce<SpeciesCount>(
    (sum, day) => ({
      starfish: sum.starfish + day.starfish,
      sea_urchin: sum.sea_urchin + day.sea_urchin,
      total: sum.total + day.total,
    }),
    { starfish: 0, sea_urchin: 0, total: 0 },
  );
}
