package com.ssafy.allblue.robot.entity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import com.ssafy.allblue.common.domain.Angle;
import com.ssafy.allblue.common.domain.RcCommand;

class RobotStateTest {

	static final Instant MEASURED_AT = Instant.parse("2026-10-19T00:35:00Z");
	static final Angle ANGLE = new Angle(1.25f, -2.8f, 92.1f);

	@DisplayName("각도를 넣으면 세 값이 그대로 저장되고 같은 각도로 돌려준다.")
	@Test
	void keepsAngleValues() {
		// when
		var state = RobotState.of(MEASURED_AT, ANGLE, 2.35f, RcCommand.FORWARD);

		// then
		assertThat(state.getMeasuredAt()).isEqualTo(MEASURED_AT);
		assertThat(state.getRoll()).isEqualTo(1.25f);
		assertThat(state.getPitch()).isEqualTo(-2.8f);
		assertThat(state.getYaw()).isEqualTo(92.1f);
		assertThat(state.getDepthM()).isEqualTo(2.35f);
		assertThat(state.getRc()).isEqualTo(RcCommand.FORWARD);
		assertThat(state.getAngle()).isEqualTo(ANGLE);
	}

	@DisplayName("각도가 null이면 세 값이 모두 null이고 각도도 null이다.")
	@Test
	void storesNullAngle() {
		// when
		var state = RobotState.of(MEASURED_AT, null, null, RcCommand.STOP);

		// then
		assertThat(state.getRoll()).isNull();
		assertThat(state.getPitch()).isNull();
		assertThat(state.getYaw()).isNull();
		assertThat(state.getDepthM()).isNull();
		assertThat(state.getAngle()).isNull();
	}

	static Stream<Angle> partialAngles() {
		return Stream.of(
			new Angle(null, 0f, 0f),
			new Angle(0f, null, 0f),
			new Angle(0f, 0f, null)
		);
	}

	@DisplayName("각도 값이 하나라도 null이면 각도를 null로 돌려준다.")
	@ParameterizedTest
	@MethodSource("partialAngles")
	void returnsNullWhenAnyComponentMissing(Angle partial) {
		// given
		var state = RobotState.of(MEASURED_AT, partial, 2.35f, RcCommand.STOP);

		// when
		var angle = state.getAngle();

		// then
		assertThat(angle).isNull();
	}

	@DisplayName("측정 시각이 없으면 만들지 않는다.")
	@Test
	void rejectsNullMeasuredAt() {
		assertThatThrownBy(() -> RobotState.of(null, ANGLE, 2.35f, RcCommand.STOP))
			.isInstanceOf(NullPointerException.class);
	}
}
