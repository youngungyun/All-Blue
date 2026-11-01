package com.ssafy.allblue.robot.event;

import java.time.Instant;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;

/**
 * 로봇 상태 저장 시 발행하는 이벤트
 */
public record RobotStateSavedEvent(
	Instant measuredAt,
	Float depthM,
	Quaternion quaternion,
	RcCommand rc
) {
}
