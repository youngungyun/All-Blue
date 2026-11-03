package com.ssafy.allblue.infra.mqtt.dto;

import java.util.UUID;

import jakarta.validation.constraints.NotNull;

public record CollectionPayload(
	@NotNull UUID eventId,
	@NotNull Long ts,
	@NotNull String species,
	Float depthM
) {
}
