package com.ssafy.allblue.connection.dto.response;

import com.ssafy.allblue.common.domain.ConnectionState;

import io.swagger.v3.oas.annotations.media.Schema;

public record LatestConnectionResponse(
	@Schema(description = "요청 당시 서버 연결 상태")
	ConnectionState state,
	@Schema(description = "마지막 heartbeat를 받은 뒤 지난 시간(ms). 아직 받은 적이 없으면 null",
		nullable = true)
	Long sinceLastHeartbeatMs
) {
}
