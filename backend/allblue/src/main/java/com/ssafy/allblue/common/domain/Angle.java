package com.ssafy.allblue.common.domain;

import jakarta.validation.constraints.NotNull;

/**
 * 로봇 자세 각도(도). 각 값은 -180~180이다.
 */
public record Angle(
	@NotNull Float roll,
	@NotNull Float pitch,
	@NotNull Float yaw
) {
}
