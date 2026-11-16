package com.ssafy.allblue.robot.entity;

import java.time.Instant;
import java.util.Objects;

import com.ssafy.allblue.common.domain.Angle;
import com.ssafy.allblue.common.domain.RcCommand;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "robot_states")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RobotState {

	@Id
	@Column(name = "measured_at", nullable = false, updatable = false)
	private Instant measuredAt;

	private Float roll;

	private Float pitch;

	private Float yaw;

	@Column(name = "depth_m")
	private Float depthM;

	@Column(name = "rc", length = 20)
	@Enumerated(EnumType.STRING)
	private RcCommand rc;

	@Builder(access = AccessLevel.PRIVATE)
	private RobotState(Instant measuredAt, Float roll, Float pitch, Float yaw,
		Float depthM, RcCommand rc) {
		this.measuredAt = measuredAt;
		this.roll = roll;
		this.pitch = pitch;
		this.yaw = yaw;
		this.depthM = depthM;
		this.rc = rc;
	}

	public static RobotState of(Instant measuredAt, Angle angle, Float depthM,
		RcCommand rc) {
		var builder = RobotState.builder()
			.measuredAt(Objects.requireNonNull(measuredAt))
			.depthM(depthM)
			.rc(rc);
		if (angle != null) {
			builder.roll(angle.roll()).pitch(angle.pitch()).yaw(angle.yaw());
		}
		return builder.build();
	}

	/**
	 * 각도 값이 하나라도 null이면 null을 응답한다.
	 */
	public Angle getAngle() {
		if (roll == null || pitch == null || yaw == null) {
			return null;
		}
		return new Angle(roll, pitch, yaw);
	}
}
