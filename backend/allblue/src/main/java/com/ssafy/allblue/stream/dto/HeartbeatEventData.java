package com.ssafy.allblue.stream.dto;

import java.time.Instant;

public record HeartbeatEventData(
	Instant receivedAt
) {
}
