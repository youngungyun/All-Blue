package com.ssafy.allblue.collection.dto.response;

import java.time.LocalDate;
import java.util.List;

import com.ssafy.allblue.common.domain.Range;

import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;

public record CollectionHeatmapResponse(
	Range range,
	List<HeatmapRow> rows
) {

	public record HeatmapRow(
		LocalDate date,
		@ArraySchema(schema =
		@Schema(description = "시간대(0~23시)별 수거 수, 아직 지나지 않은 시간대는 null", nullable = true))
		List<Long> counts
	) {
	}
}
