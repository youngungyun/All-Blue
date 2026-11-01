package com.ssafy.allblue.stream.dto;

import java.time.Instant;

public record ConnectionEventData(
	String state,
	Instant changedAt
) {
}
