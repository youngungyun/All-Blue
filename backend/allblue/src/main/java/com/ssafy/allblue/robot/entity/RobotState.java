package com.ssafy.allblue.robot.entity;

import java.time.Instant;
import java.util.Objects;

import com.ssafy.allblue.common.domain.Quaternion;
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

	private Float qw;

	private Float qx;

	private Float qy;

	private Float qz;

	@Column(name = "depth_m")
	private Float depthM;

	@Column(name = "rc", length = 20)
	@Enumerated(EnumType.STRING)
	private RcCommand rc;

	@Builder(access = AccessLevel.PRIVATE)
	private RobotState(Instant measuredAt, Float qw, Float qx, Float qy, Float qz,
		Float depthM, RcCommand rc) {
		this.measuredAt = measuredAt;
		this.qw = qw;
		this.qx = qx;
		this.qy = qy;
		this.qz = qz;
		this.depthM = depthM;
		this.rc = rc;
	}

	public static RobotState of(Instant measuredAt, Quaternion quaternion, Float depthM,
		RcCommand rc) {
		var builder = RobotState.builder()
			.measuredAt(Objects.requireNonNull(measuredAt))
			.depthM(depthM)
			.rc(rc);
		if (quaternion != null) {
			builder.qw(quaternion.w()).qx(quaternion.x()).qy(quaternion.y()).qz(quaternion.z());
		}
		return builder.build();
	}

	/**
	 * 쿼터니언 값이 하나라도 null이면 null을 응답한다.
	 */
	public Quaternion getQuaternion() {
		if (qw == null || qx == null || qy == null || qz == null) {
			return null;
		}
		return new Quaternion(qw, qx, qy, qz);
	}
}
