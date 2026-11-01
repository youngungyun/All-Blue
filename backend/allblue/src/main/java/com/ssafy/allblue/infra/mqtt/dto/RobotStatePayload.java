package com.ssafy.allblue.infra.mqtt.dto;

import com.ssafy.allblue.common.domain.Quaternion;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record RobotStatePayload(
	@NotNull Long ts,
	Float depthM,
	@Valid Quaternion q,
	@NotNull String rc
) {
}
