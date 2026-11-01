package com.ssafy.allblue.stream.dto;

import java.time.Instant;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;

public record StateEventData(
	Instant ts,
	Float depthM,
	Quaternion q,
	RcCommand rc
) {
}
