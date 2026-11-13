package com.ssafy.allblue.robot.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.robot.entity.RobotState;
import com.ssafy.allblue.support.container.PostgresContainerConfig;

/**
 * native INSERT(ON CONFLICT, null 바인딩), 범위 조회, 벌크 DELETE를 실제 PostgreSQL에서 확인한다.
 * 슬라이스 테스트라 스케줄러와 MQTT는 뜨지 않고, 각 테스트는 트랜잭션이 롤백되어 데이터가 섞이지 않는다.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(PostgresContainerConfig.class)
class RobotStateRepositoryTest {

	static final Instant BASE = Instant.parse("2026-10-19T00:35:00Z");

	@Autowired
	RobotStateRepository repository;

	int insert(Instant measuredAt, RcCommand rc) {
		return repository.insertIfAbsent(measuredAt, 1f, 0f, 0f, 0f, 2.35f, rc.name());
	}

	@Nested
	@DisplayName("insertIfAbsent")
	class InsertIfAbsent {

		@DisplayName("모든 값을 저장하고 1을 반환한다.")
		@Test
		void insertsAllValues() {
			// when
			int inserted = repository.insertIfAbsent(BASE, 0.9987f, 0.0123f, -0.0241f, 0.0432f, 2.35f, "FORWARD");

			// then
			assertThat(inserted).isEqualTo(1);
			var saved = repository.findById(BASE).orElseThrow();
			assertThat(saved.getQuaternion()).isEqualTo(new Quaternion(0.9987f, 0.0123f, -0.0241f, 0.0432f));
			assertThat(saved.getDepthM()).isEqualTo(2.35f);
			assertThat(saved.getRc()).isEqualTo(RcCommand.FORWARD);
		}

		@DisplayName("쿼터니언과 수심이 null이어도 저장한다.")
		@Test
		void insertsNullSensorValues() {
			// when
			int inserted = repository.insertIfAbsent(BASE, null, null, null, null, null, "NO_SIGNAL");

			// then
			assertThat(inserted).isEqualTo(1);
			var saved = repository.findById(BASE).orElseThrow();
			assertThat(saved.getQuaternion()).isNull();
			assertThat(saved.getDepthM()).isNull();
			assertThat(saved.getRc()).isEqualTo(RcCommand.NO_SIGNAL);
		}

		@DisplayName("같은 측정 시각이 이미 있으면 0을 반환하고 처음 값을 유지한다.")
		@Test
		void ignoresDuplicateMeasuredAt() {
			// given
			insert(BASE, RcCommand.FORWARD);

			// when
			int inserted = insert(BASE, RcCommand.STOP);

			// then
			assertThat(inserted).isZero();
			assertThat(repository.count()).isEqualTo(1);
			assertThat(repository.findById(BASE).orElseThrow().getRc()).isEqualTo(RcCommand.FORWARD);
		}
	}

	@Nested
	@DisplayName("findByMeasuredAtBetweenOrderByMeasuredAtAsc")
	class FindBetween {

		@DisplayName("from과 to를 포함하고 구간 밖은 제외한다.")
		@Test
		void includesBothEnds() {
			// given
			var to = BASE.plusSeconds(10);
			insert(BASE.minusMillis(1), RcCommand.STOP);
			insert(BASE, RcCommand.STOP);
			insert(to, RcCommand.STOP);
			insert(to.plusMillis(1), RcCommand.STOP);

			// when
			var result = repository.findByMeasuredAtBetweenOrderByMeasuredAtAsc(BASE, to);

			// then
			assertThat(result)
				.extracting(RobotState::getMeasuredAt)
				.containsExactly(BASE, to);
		}

		@DisplayName("저장 순서와 상관없이 측정 시각 오름차순으로 반환한다.")
		@Test
		void ordersByMeasuredAtAscending() {
			// given
			insert(BASE.plusSeconds(2), RcCommand.STOP);
			insert(BASE, RcCommand.STOP);
			insert(BASE.plusSeconds(1), RcCommand.STOP);

			// when
			var result = repository.findByMeasuredAtBetweenOrderByMeasuredAtAsc(BASE, BASE.plusSeconds(10));

			// then
			assertThat(result)
				.extracting(RobotState::getMeasuredAt)
				.containsExactly(BASE, BASE.plusSeconds(1), BASE.plusSeconds(2));
		}
	}

	@Nested
	@DisplayName("findTopByOrderByMeasuredAtDesc")
	class FindLatest {

		@DisplayName("저장 순서와 상관없이 측정 시각이 가장 늦은 상태를 반환한다.")
		@Test
		void returnsLatestMeasuredAt() {
			// given
			insert(BASE.plusSeconds(2), RcCommand.FORWARD);
			insert(BASE.plusSeconds(5), RcCommand.STOP);
			insert(BASE, RcCommand.LEFT);

			// when
			var result = repository.findTopByOrderByMeasuredAtDesc();

			// then
			assertThat(result).get()
				.extracting(RobotState::getMeasuredAt, RobotState::getRc)
				.containsExactly(BASE.plusSeconds(5), RcCommand.STOP);
		}

		@DisplayName("저장된 상태가 없으면 빈 값을 반환한다.")
		@Test
		void returnsEmptyWhenNoState() {
			// when & then
			assertThat(repository.findTopByOrderByMeasuredAtDesc()).isEmpty();
		}
	}

	@Nested
	@DisplayName("deleteByMeasuredAtBefore")
	class DeleteBefore {

		@DisplayName("기준 시각보다 이전만 지우고 지운 개수를 반환한다. 기준 시각과 같으면 남긴다.")
		@Test
		void deletesStrictlyBefore() {
			// given
			insert(BASE.minusSeconds(2), RcCommand.STOP);
			insert(BASE.minusMillis(1), RcCommand.STOP);
			insert(BASE, RcCommand.STOP);
			insert(BASE.plusSeconds(1), RcCommand.STOP);

			// when
			int deleted = repository.deleteByMeasuredAtBefore(BASE);

			// then
			assertThat(deleted).isEqualTo(2);
			assertThat(repository.findAll())
				.extracting(RobotState::getMeasuredAt)
				.containsExactlyInAnyOrder(BASE, BASE.plusSeconds(1));
		}

		@DisplayName("지울 상태가 없으면 0을 반환한다.")
		@Test
		void returnsZeroWhenNothingToDelete() {
			// given
			insert(BASE, RcCommand.STOP);

			// when
			int deleted = repository.deleteByMeasuredAtBefore(BASE);

			// then
			assertThat(deleted).isZero();
		}
	}
}
