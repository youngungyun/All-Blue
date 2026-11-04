package com.ssafy.allblue.connection.dto.response;

import java.time.Instant;
import java.util.List;

import com.ssafy.allblue.common.domain.ConnectionState;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

@Builder
public record ConnectionTimelineResponse(
	@Schema(description = "타임라인 윈도우의 시작 시간")
	Instant windowStart,
	@Schema(description = "타임라인 윈도우의 끝 시간")
	Instant windowEnd,
	@Schema(description = "타임라인 윈도우의 각 부분")
	List<Segment> segments
) {

	@Builder
	public record Segment(
		@Schema(description = "해당 세그먼트가 의미하는 연결 상태")
		ConnectionState state,
		@Schema(description = "세그먼트의 시작 시간")
		Instant start,
		@Schema(description = "세그먼트의 끝 시간, 마지막 세그먼트면 null", nullable = true)
		Instant end
	) {
	}
}
