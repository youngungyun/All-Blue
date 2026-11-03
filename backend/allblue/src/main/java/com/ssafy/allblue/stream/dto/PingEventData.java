package com.ssafy.allblue.stream.dto;

import java.time.Instant;

public record PingEventData(
	Instant serverTime
) {
}
