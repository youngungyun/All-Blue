package com.ssafy.allblue.mock.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.HashSet;
import java.util.SplittableRandom;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.domain.Species;

class MockRobotMotionTest {

	static double norm(Quaternion q) {
		return Math.sqrt(q.w() * q.w() + q.x() * q.x() + q.y() * q.y() + q.z() * q.z());
	}

	@DisplayName("오래 움직여도 수심은 범위 안에 있고 자세는 단위 쿼터니언이다.")
	@Test
	void staysWithinBounds() {
		// given
		var motion = new MockRobotMotion(new SplittableRandom(42));

		for (int i = 0; i < 5_000; i++) {
			// when
			var sample = motion.next();

			// then
			assertThat((double)sample.depthM()).isBetween(MockRobotMotion.MIN_DEPTH, MockRobotMotion.MAX_DEPTH);
			assertThat(norm(sample.q())).isCloseTo(1.0, within(1e-5));
			assertThat(sample.rc()).isNotNull().isNotEqualTo(RcCommand.NO_SIGNAL);
		}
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

	@DisplayName("각이 모두 0이면 회전 없는 쿼터니언, yaw만 있으면 z축 회전이다.")
	@Test
	void convertsEulerToQuaternion() {
		// when
		var identity = MockRobotMotion.toQuaternion(0, 0, 0);
		var yaw = MockRobotMotion.toQuaternion(Math.PI / 2, 0, 0);

		// then
		assertThat(identity).isEqualTo(new Quaternion(1f, 0f, 0f, 0f));
		assertThat((double)yaw.w()).isCloseTo(Math.sqrt(0.5), within(1e-6));
		assertThat((double)yaw.z()).isCloseTo(Math.sqrt(0.5), within(1e-6));
		assertThat((double)yaw.x()).isCloseTo(0, within(1e-6));
		assertThat((double)yaw.y()).isCloseTo(0, within(1e-6));
	}
}
