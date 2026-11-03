package com.ssafy.allblue.common.domain;

import jakarta.validation.constraints.NotNull;

public record Quaternion(
	@NotNull Float w,
	@NotNull Float x,
	@NotNull Float y,
	@NotNull Float z
) {
}
