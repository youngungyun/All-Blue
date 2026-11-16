package com.ssafy.allblue.mock.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.HashSet;
import java.util.SplittableRandom;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.ssafy.allblue.common.domain.Angle;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.domain.Species;

class MockRobotMotionTest {

	@DisplayName("오래 움직여도 수심은 범위 안에 있고 각도는 -180~180도, 기울기는 ±MAX_TILT 안에 있다.")
	@Test
	void staysWithinBounds() {
		// given
		var motion = new MockRobotMotion(new SplittableRandom(42));

		for (int i = 0; i < 5_000; i++) {
			// when
			var sample = motion.next();

			// then
			assertThat((double)sample.depthM()).isBetween(MockRobotMotion.MIN_DEPTH, MockRobotMotion.MAX_DEPTH);
			double maxTilt = Math.toDegrees(MockRobotMotion.MAX_TILT) + 1e-3;
			assertThat((double)sample.angle().roll()).isBetween(-maxTilt, maxTilt);
			assertThat((double)sample.angle().pitch()).isBetween(-maxTilt, maxTilt);
			assertThat((double)sample.angle().yaw()).isBetween(-180.0, 180.0);
			assertThat(sample.rc()).isNotNull().isNotEqualTo(RcCommand.NO_SIGNAL);
		}
	}

	@DisplayName("자세가 3D 화면에서 보일 만큼 바뀐다. 선회 중에는 상태 하나마다 yaw가 8도 넘게 바뀐다.")
	@Test
	void attitudeChangesVisibly() {
		// given
		var motion = new MockRobotMotion(new SplittableRandom(11));
		var previous = motion.next().angle();
		double largest = 0;

		for (int i = 0; i < 1_000; i++) {
			// when
			var current = motion.next().angle();
			largest = Math.max(largest, yawDifference(previous, current));
			previous = current;
		}

		// then
		assertThat(largest).isGreaterThan(8.0);
	}

	/** 두 자세의 yaw 차이(도). -180과 180 경계를 넘으면 짧은 쪽으로 잰다. */
	static double yawDifference(Angle a, Angle b) {
		return Math.abs(Math.IEEEremainder(b.yaw() - a.yaw(), 360));
	}

	@DisplayName("RC 명령은 정해진 개수만큼 유지하다가 바뀐다.")
	@Test
	void holdsRcCommand() {
		// given
		var motion = new MockRobotMotion(new SplittableRandom(7));
		var seen = new HashSet<RcCommand>();

		for (int block = 0; block < 50; block++) {
			// when
			var first = motion.next().rc();
			seen.add(first);
			for (int i = 1; i < MockRobotMotion.RC_HOLD_SAMPLES; i++) {
				// then
				assertThat(motion.next().rc()).isEqualTo(first);
			}
		}
		assertThat(seen).hasSizeGreaterThan(3);
	}

	@DisplayName("수거할 종은 불가사리와 성게가 모두 나온다.")
	@Test
	void picksBothSpecies() {
		// given
		var motion = new MockRobotMotion(new SplittableRandom(3));
		var seen = new HashSet<Species>();

		// when
		for (int i = 0; i < 100; i++) {
			seen.add(motion.nextSpecies());
		}

		// then
		assertThat(seen).containsExactlyInAnyOrder(Species.values());
	}

	@DisplayName("depth()는 가장 최근 상태의 수심이다.")
	@Test
	void depthIsLatestSample() {
		// given
		var motion = new MockRobotMotion(new SplittableRandom(1));

		// when
		var sample = motion.next();

		// then
		assertThat(motion.depth()).isEqualTo(sample.depthM());
	}

	@DisplayName("rad 자세를 도로 바꾸고, 쌓인 yaw는 -180~180으로 감싼다.")
	@Test
	void convertsRadiansToDegrees() {
		// when
		var identity = MockRobotMotion.toAngle(0, 0, 0);
		var tilted = MockRobotMotion.toAngle(Math.PI / 2, Math.PI / 18, -Math.PI / 36);
		var wrapped = MockRobotMotion.toAngle(Math.toRadians(190), 0, 0);
		var turnedTwice = MockRobotMotion.toAngle(Math.toRadians(-370), 0, 0);

		// then
		assertThat(identity).isEqualTo(new Angle(0f, 0f, 0f));
		assertThat((double)tilted.yaw()).isCloseTo(90, within(1e-4));
		assertThat((double)tilted.pitch()).isCloseTo(10, within(1e-4));
		assertThat((double)tilted.roll()).isCloseTo(-5, within(1e-4));
		assertThat((double)wrapped.yaw()).isCloseTo(-170, within(1e-4));
		assertThat((double)turnedTwice.yaw()).isCloseTo(-10, within(1e-4));
	}
}
