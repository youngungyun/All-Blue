package com.ssafy.allblue.collection.event;

import java.time.Instant;
import java.util.UUID;

import com.ssafy.allblue.common.domain.Species;

/**
 * 수거 발생 시 발행되는 이벤트
 */
public record CollectionSavedEvent(
	Long id,
	UUID eventId,
	Instant collectedAt,
	Species species,
	Float depthM
) {
}
