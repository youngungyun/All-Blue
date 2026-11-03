package com.ssafy.allblue.connection.event;

import java.time.Instant;

import com.ssafy.allblue.connection.entity.ConnectionEvent;

/**
 * 연결 상태 변경 시 발행되는 이벤트
 */
public record ConnectionStateChangedEvent(
	ConnectionEvent.State state,
	Instant changedAt
) {
}
