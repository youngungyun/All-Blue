import { useState } from "react";
import { useCollections } from "../../api/collections";
import type { CollectionListParams } from "../../api/collections";
import { kstDayBounds } from "../../lib/time";
import type { RecordsFilters } from "./useStatsFilters";

/**
 * 수거 기록 표의 조건을 API 조건으로 바꾼다. 기간은 시작일 00:00부터 끝일 24:00(KST)까지다.
 */
function toListParams(filters: RecordsFilters): CollectionListParams {
  return {
    order: filters.order,
    species: filters.species === "all" ? undefined : filters.species,
    from: filters.from ? kstDayBounds(filters.from).start : undefined,
    to: filters.to ? kstDayBounds(filters.to).end : undefined,
  };
}

/**
 * 수거 기록을 커서 페이지 단위로 오가며 한 페이지씩 보여 주는 상태.
 *
 * - 조건이 바뀌면 첫 페이지로 돌아간다(렌더 중에 맞춘다).
 * - 이미 받은 페이지로 돌아갈 때는 다시 부르지 않는다. 다음 페이지가 없을 때만 받는다.
 *
 * @param filters 기간, 종, 정렬 조건
 * @returns `params`는 같은 조건으로 CSV를 내려받을 때도 쓴다.
 */
export function useCollectionPaging(filters: RecordsFilters) {
  const params = toListParams(filters);
  const paramsKey = JSON.stringify(params);
  const [paging, setPaging] = useState({ key: paramsKey, index: 0 });
  const pageIndex = paging.key === paramsKey ? paging.index : 0;
  const records = useCollections(params);

  const page = records.data?.pages[pageIndex];
  const hasNext =
    records.data !== undefined &&
    (pageIndex < records.data.pages.length - 1 || records.hasNextPage);

  const goPrevious = () => setPaging({ key: paramsKey, index: pageIndex - 1 });
  const goNext = async () => {
    if (records.data && pageIndex >= records.data.pages.length - 1) {
      await records.fetchNextPage();
    }
    setPaging({ key: paramsKey, index: pageIndex + 1 });
  };

  return { params, records, page, pageIndex, hasNext, goPrevious, goNext };
}
