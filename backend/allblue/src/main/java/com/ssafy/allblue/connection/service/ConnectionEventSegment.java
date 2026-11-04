package com.ssafy.allblue.connection.service;

import java.time.Duration;
import java.time.Instant;

import com.ssafy.allblue.common.domain.ConnectionState;

/**
 * 연결 상태 이벤트의 시작과 끝을 저장한 VO
 */
public record ConnectionEventSegment(
	ConnectionState state,
	Instant start,
	Instant end
) {
	// end == null 이면 현재 진행중인 구간

	public boolean ongoing() {
		return end == null;
	}

	/**
	 * 시작 시간과 종료 시간 사이의 차이를 구한다.
	 */
	public Duration duration(Instant now) {
		return Duration.between(start, ongoing() ? now : end);
	}
}
