package com.ssafy.allblue.infra.mqtt.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.ssafy.allblue.common.domain.Angle;
import com.ssafy.allblue.common.domain.RcCommand;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record RobotStatePayload(
	@NotNull Long ts,
	Float depthM,
	@Valid Angle angle,
	@NotNull @JsonFormat(with = JsonFormat.Feature.ACCEPT_CASE_INSENSITIVE_VALUES)
	RcCommand rc
) {
}
