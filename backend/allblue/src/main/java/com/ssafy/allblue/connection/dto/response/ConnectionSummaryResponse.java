package com.ssafy.allblue.connection.dto.response;

import java.time.Instant;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

@Builder
@Schema(description = "24시간 내의 연결 상태 요약")
public record ConnectionSummaryResponse(
	@Schema(description = "가동률 (0~1)", nullable = true)
	Double uptimeRatio,
	@Schema(description = "연결 끊김 횟수")
	Integer disconnectCount,
	@Schema(description = "평균 끊김 지속 시간")
	Long avgDisconnectMs,
	@Schema(description = "최장 끊김 지속 시간")
	Long maxDisconnectMs,
	@Schema(nullable = true)
	LastDisconnect lastDisconnect
) {

	public record LastDisconnect(
		@Schema(description = "가장 최근의 끊김 시작 시간")
		Instant startedAt,
		@Schema(description = "현재 끊김 여부")
		Boolean ongoing
	) {

	}
}
