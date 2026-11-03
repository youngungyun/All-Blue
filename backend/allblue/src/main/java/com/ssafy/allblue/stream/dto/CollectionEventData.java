package com.ssafy.allblue.stream.dto;

import java.time.Instant;
import java.util.UUID;

public record CollectionEventData(
	Long id,
	UUID eventId,
	Instant collectedAt,
	String species,
	Float depthM
) {
}
