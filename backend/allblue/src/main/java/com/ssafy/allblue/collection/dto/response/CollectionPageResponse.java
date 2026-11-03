package com.ssafy.allblue.collection.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.ssafy.allblue.common.domain.Species;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

public record CollectionPageResponse(
	List<CollectionResponse> items,
	@Schema(description = "다음 커서를 나타내는, Base64로 인코딩한 값, 마지막 페이지면 null")
	String nextCursor
) {

	@Builder
	public record CollectionResponse(
		Long id,
		UUID eventId,
		@Schema(description = "수거한 시간")
		Instant collectedAt,
		Species species,
		@Schema(description = "수거한 수심", nullable = true)
		Float depthM
	) {
	}
}
