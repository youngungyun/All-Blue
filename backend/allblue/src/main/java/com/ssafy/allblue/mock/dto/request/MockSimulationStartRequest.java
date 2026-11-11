package com.ssafy.allblue.mock.dto.request;

import com.ssafy.allblue.mock.service.MockCollectionInterval;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

public record MockSimulationStartRequest(
	@Schema(description = "수거 기록 간격. fast 10초, normal 30초, slow 1분")
	@NotNull MockCollectionInterval collectionInterval
) {
}
