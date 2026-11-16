package com.ssafy.allblue.stream.dto;

import java.time.Instant;

import com.ssafy.allblue.common.domain.Angle;
import com.ssafy.allblue.common.domain.RcCommand;

public record StateEventData(
	Instant ts,
	Float depthM,
	Angle angle,
	RcCommand rc
) {
}
