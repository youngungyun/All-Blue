import { useNotificationStore } from "../../stores/notificationStore";
import CollectionDetailDialog from "./CollectionDetailDialog";
import CollectionHeatmapCard from "./CollectionHeatmapCard";
import CollectionRecordsCard from "./CollectionRecordsCard";
import CollectionTrendCard from "./CollectionTrendCard";
import { useStatsFilters } from "./useStatsFilters";

/**
 * 통계 화면. Figma 통계(67:1750 데스크톱)
 *
 * 위에는 수거 추이와 시간대별 히트맵(데스크톱에서 나란히), 아래에는 수거 기록 표.
 * 모든 조건은 URL 검색 파라미터에 있어 새로고침·공유해도 같은 화면이 나온다.
 */
export default function StatsPage() {
  const [filters, setFilters] = useStatsFilters();
  const markRead = useNotificationStore((state) => state.markRead);

  const openRecord = (id: number) => {
    markRead(id);
    void setFilters({ collection: id });
  };

  return (
    <div className="grid gap-(--layout-gap) desktop:grid-cols-2">
      <CollectionTrendCard
        range={filters.range}
        onRangeChange={(range) => void setFilters({ range })}
      />
      <CollectionHeatmapCard
        range={filters.heatmapRange}
        onRangeChange={(heatmapRange) => void setFilters({ heatmapRange })}
        species={filters.heatmapSpecies}
        onSpeciesChange={(heatmapSpecies) =>
          void setFilters({ heatmapSpecies })
        }
      />
      <CollectionRecordsCard
        className="desktop:col-span-2"
        filters={filters}
        onFiltersChange={(next) => void setFilters(next)}
        onOpen={openRecord}
      />
      <CollectionDetailDialog
        id={filters.collection}
        onClose={() => void setFilters({ collection: null })}
      />
    </div>
  );
}
