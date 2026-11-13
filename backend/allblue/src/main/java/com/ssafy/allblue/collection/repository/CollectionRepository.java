package com.ssafy.allblue.collection.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.collection.entity.Collection;

public interface CollectionRepository
	extends JpaRepository<Collection, Long>, JpaSpecificationExecutor<Collection> {

	/**
	 * 오늘(KST 00:00:00 이후)과 이번 주(KST 월요일 00:00:00 이후)의 종 별 수거 기록 수를 요청하는 쿼리
	 */
	@Query(value = """
		SELECT
			COUNT(*) FILTER (WHERE collected_at >= :todayStart AND species = 'STARFISH')
			AS "todayStarfish",
			COUNT(*) FILTER (WHERE collected_at >= :todayStart AND species = 'SEA_URCHIN')
			AS "todaySeaUrchin",
			COUNT(*) FILTER (WHERE species = 'STARFISH')
			AS "weekStarfish",
			COUNT(*) FILTER (WHERE species = 'SEA_URCHIN')
			AS "weekSeaUrchin"
		FROM collections
		WHERE collected_at >= :weekStart
		""", nativeQuery = true
	)
	CollectionSummaryRow summarize(@Param("todayStart") Instant todayStart, @Param("weekStart") Instant weekStart);

	@Transactional
	@Query(value = """
			INSERT INTO collections (event_id, collected_at, received_at, species, depth_m,
					front_image_key, bottom_image_key)
				VALUES (:eventId, :collectedAt, :receivedAt, :species, :depthM,
					:frontImageKey, :bottomImageKey)
				ON CONFLICT DO NOTHING
				RETURNING *
		""", nativeQuery = true)
	Optional<Collection> insertIfAbsent(@Param("eventId") UUID eventId, @Param("collectedAt") Instant collectedAt,
		@Param("receivedAt") Instant receivedAt, @Param("species") String species,
		@Param("depthM") Float depthM, @Param("frontImageKey") String frontImageKey,
		@Param("bottomImageKey") String bottomImageKey);

	@Query(value = """
			SELECT
				(collected_at AT TIME ZONE 'Asia/Seoul')::date AS "date",
				extract(hour FROM collected_at AT TIME ZONE 'Asia/Seoul')::int AS "hour",
				species AS "species",
				count(*) AS "count"
			FROM collections
			WHERE collected_at >= :from
			GROUP BY 1, 2, 3
		""", nativeQuery = true)
	List<CollectionCountRow> countByDateHourSpecies(@Param("from") Instant from);

}
