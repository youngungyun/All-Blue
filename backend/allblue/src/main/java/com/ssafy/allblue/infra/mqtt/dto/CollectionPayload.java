package com.ssafy.allblue.infra.mqtt.dto;

import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.ssafy.allblue.common.domain.Species;

import jakarta.validation.constraints.NotNull;

public record CollectionPayload(
	@NotNull UUID eventId,
	@NotNull Long ts,
	@NotNull @JsonFormat(with = JsonFormat.Feature.ACCEPT_CASE_INSENSITIVE_VALUES)
	Species species,
	Float depthM
) {
}
