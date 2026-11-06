import CollectionDetailDialog from "./CollectionDetailDialog";
import CollectionHeatmapCard from "./CollectionHeatmapCard";
import CollectionRecordsCard from "./CollectionRecordsCard";
import CollectionTrendCard from "./CollectionTrendCard";

/**
 * 통계 화면. Figma 통계(67:1750 데스크톱)
 *
 * 위에는 수거 추이와 시간대별 히트맵(데스크톱에서 나란히), 아래에는 수거 기록 표.
 * 모든 조건은 URL 검색 파라미터에 있어 새로고침·공유해도 같은 화면이 나온다.
 * 조건은 카드가 각자 구독한다. 이 화면은 배치만 맡아서, 한 카드의 조건을 바꿔도 다른 카드를 다시 그리지 않는다.
 */
export default function StatsPage() {
  return (
    <div className="grid gap-(--layout-gap) desktop:grid-cols-2">
      <CollectionTrendCard />
      <CollectionHeatmapCard />
      <CollectionRecordsCard className="desktop:col-span-2" />
      <CollectionDetailDialog />
    </div>
  );
}
