package com.ssafy.allblue.ping.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * {@code GET /api/ping} 응답입니다.
 *
 * @param status     항상 {@code "ok"}
 * @param serverTime 응답 시점의 서버 시각 (ISO 8601, KST 오프셋)
 */
public record PingResponse(
	String status,
	@JsonProperty("server_time") String serverTime
) {
}
