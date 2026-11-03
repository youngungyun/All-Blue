package com.ssafy.allblue.robot.entity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;

class RobotStateTest {

	static final Instant MEASURED_AT = Instant.parse("2026-10-19T00:35:00Z");
	static final Quaternion QUATERNION = new Quaternion(0.9987f, 0.0123f, -0.0241f, 0.0432f);

	@DisplayName("쿼터니언을 넣으면 네 값이 그대로 저장되고 같은 쿼터니언으로 돌려준다.")
	@Test
	void keepsQuaternionValues() {
		// when
		var state = RobotState.of(MEASURED_AT, QUATERNION, 2.35f, RcCommand.FORWARD);

		// then
		assertThat(state.getMeasuredAt()).isEqualTo(MEASURED_AT);
		assertThat(state.getQw()).isEqualTo(0.9987f);
		assertThat(state.getQx()).isEqualTo(0.0123f);
		assertThat(state.getQy()).isEqualTo(-0.0241f);
		assertThat(state.getQz()).isEqualTo(0.0432f);
		assertThat(state.getDepthM()).isEqualTo(2.35f);
		assertThat(state.getRc()).isEqualTo(RcCommand.FORWARD);
		assertThat(state.getQuaternion()).isEqualTo(QUATERNION);
	}

	@DisplayName("쿼터니언이 null이면 네 값이 모두 null이고 쿼터니언도 null이다.")
	@Test
	void storesNullQuaternion() {
		// when
		var state = RobotState.of(MEASURED_AT, null, null, RcCommand.STOP);

		// then
		assertThat(state.getQw()).isNull();
		assertThat(state.getQx()).isNull();
		assertThat(state.getQy()).isNull();
		assertThat(state.getQz()).isNull();
		assertThat(state.getDepthM()).isNull();
		assertThat(state.getQuaternion()).isNull();
	}

	static Stream<Quaternion> partialQuaternions() {
		return Stream.of(
			new Quaternion(null, 0f, 0f, 0f),
			new Quaternion(1f, null, 0f, 0f),
			new Quaternion(1f, 0f, null, 0f),
			new Quaternion(1f, 0f, 0f, null)
		);
	}

	@DisplayName("쿼터니언 값이 하나라도 null이면 쿼터니언을 null로 돌려준다.")
	@ParameterizedTest
	@MethodSource("partialQuaternions")
	void returnsNullWhenAnyComponentMissing(Quaternion partial) {
		// given
		var state = RobotState.of(MEASURED_AT, partial, 2.35f, RcCommand.STOP);

		// when
		var quaternion = state.getQuaternion();

		// then
		assertThat(quaternion).isNull();
	}

	@DisplayName("측정 시각이 없으면 만들지 않는다.")
	@Test
	void rejectsNullMeasuredAt() {
		assertThatThrownBy(() -> RobotState.of(null, QUATERNION, 2.35f, RcCommand.STOP))
			.isInstanceOf(NullPointerException.class);
	}
}
