package com.ssafy.allblue.connection.event;

import java.time.Instant;

/**
 * 로봇 heartbeat를 받을 때마다 발행되는 이벤트. 대시보드의 수신 신호 그래프가 쓴다.
 *
 * @param receivedAt 서버가 받은 시각
 */
public record HeartbeatReceivedEvent(
	Instant receivedAt
) {
}
