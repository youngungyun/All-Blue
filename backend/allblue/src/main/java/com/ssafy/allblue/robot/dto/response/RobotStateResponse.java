package com.ssafy.allblue.robot.dto.response;

import java.time.Instant;
import java.util.List;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;

import io.swagger.v3.oas.annotations.media.Schema;

public record RobotStateResponse(
	@Schema(description = "리플레이 시작 시간")
	Instant from,
	@Schema(description = "리플레이 끝 시간")
	Instant to,
	List<Sample> samples
) {

	public record Sample(
		@Schema(description = "측정 시간")
		Instant ts,
		Float depthM,
		Quaternion q,
		RcCommand rc
	) {
	}
}
