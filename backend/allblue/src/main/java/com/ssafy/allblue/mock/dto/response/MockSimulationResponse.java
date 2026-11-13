package com.ssafy.allblue.mock.dto.response;

import java.time.Instant;

import com.ssafy.allblue.mock.service.MockCollectionInterval;

import io.swagger.v3.oas.annotations.media.Schema;

public record MockSimulationResponse(
	boolean running,
	@Schema(description = "실행 중이 아니면 null")
	MockCollectionInterval collectionInterval,
	@Schema(description = "실행 중이 아니면 null")
	Instant startedAt,
	@Schema(description = "자동으로 멈추는 시각. 실행 중이 아니면 null")
	Instant endsAt,
	@Schema(description = "이번 실행에서 만든 개수. 실행 중이 아니면 모두 0")
	Counts counts
) {

	public static MockSimulationResponse stopped() {
		return new MockSimulationResponse(false, null, null, null, new Counts(0, 0, 0));
	}

	public record Counts(
		long heartbeat,
		long state,
		long collection
	) {
	}
}
