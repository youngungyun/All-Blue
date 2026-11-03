package com.ssafy.allblue.collection.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

public record CollectionSummaryResponse(
	@Schema(description = "오늘의 수거 기록")
	SpeciesCount today,
	@Schema(description = "이번 주의 수거 기록")
	SpeciesCount thisWeek
) {

	@Builder
	public record SpeciesCount(
		@Schema(description = "수거한 불가사리 수")
		long starfish,
		@Schema(description = "수거한 성게 수")
		long seaUrchin,
		@Schema(description = "총 수거한 생물 수")
		long total
	) {
	}
}
