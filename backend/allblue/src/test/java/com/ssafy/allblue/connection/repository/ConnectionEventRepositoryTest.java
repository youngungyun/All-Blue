package com.ssafy.allblue.connection.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;

import com.ssafy.allblue.common.domain.ConnectionState;
import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.support.container.PostgresContainerConfig;

/**
 * 파생 쿼리가 의도한 정렬·경계 조건으로 동작하는지 실제 PostgreSQL에서 확인한다.
 * 슬라이스 테스트라 스케줄러와 MQTT는 뜨지 않고, 각 테스트는 트랜잭션이 롤백되어 데이터가 섞이지 않는다.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(PostgresContainerConfig.class)
class ConnectionEventRepositoryTest {

	static final Instant BASE = Instant.parse("2026-10-10T09:00:00Z");

	@Autowired
	ConnectionEventRepository repository;

	ConnectionEvent save(Instant changedAt, ConnectionState state) {
		return repository.saveAndFlush(ConnectionEvent.of(changedAt, state));
	}

	@Nested
	@DisplayName("findTop1ByOrderByChangedAtDescIdDesc")
	class FindLatest {

		@DisplayName("데이터가 없으면 빈 값을 반환한다.")
		@Test
		void returnsEmptyWhenNoData() {
			// when
			var result = repository.findTop1ByOrderByChangedAtDescIdDesc();

			// then
			assertThat(result).isEmpty();
		}

		@DisplayName("저장 순서와 상관없이 changedAt이 가장 늦은 이벤트를 반환한다.")
		@Test
		void returnsLatestByChangedAt() {
			// given
			save(BASE.plusSeconds(20), ConnectionState.DELAYED);
			var latest = save(BASE.plusSeconds(30), ConnectionState.DISCONNECTED);
			save(BASE.plusSeconds(10), ConnectionState.NORMAL);

			// when
			var result = repository.findTop1ByOrderByChangedAtDescIdDesc();

			// then
			assertThat(result).isPresent();
			assertThat(result.get().getId()).isEqualTo(latest.getId());
			assertThat(result.get().getState()).isEqualTo(ConnectionState.DISCONNECTED);
		}

		@DisplayName("changedAt이 같으면 id가 가장 큰 이벤트를 반환한다.")
		@Test
		void returnsLargestIdWhenChangedAtTies() {
			// given
			save(BASE, ConnectionState.NORMAL);
			var last = save(BASE, ConnectionState.DELAYED);

			// when
			var result = repository.findTop1ByOrderByChangedAtDescIdDesc();

			// then
			assertThat(result).isPresent();
			assertThat(result.get().getId()).isEqualTo(last.getId());
		}
	}

	@Nested
	@DisplayName("findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc")
	class FindFrom {

		@DisplayName("데이터가 없으면 빈 목록을 반환한다.")
		@Test
		void returnsEmptyWhenNoData() {
			// when
			var result = repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(BASE);

			// then
			assertThat(result).isEmpty();
		}

		@DisplayName("from 이전 이벤트는 제외하고 from과 같은 시각은 포함한다.")
		@Test
		void includesFromAndExcludesBefore() {
			// given
			save(BASE.minusSeconds(1), ConnectionState.NORMAL);
			var atFrom = save(BASE, ConnectionState.DELAYED);
			var after = save(BASE.plusSeconds(1), ConnectionState.DISCONNECTED);

			// when
			var result = repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(BASE);

			// then
			assertThat(result)
				.extracting(ConnectionEvent::getId)
				.containsExactly(atFrom.getId(), after.getId());
		}

		@DisplayName("저장 순서와 상관없이 changedAt 오름차순으로 반환한다.")
		@Test
		void ordersByChangedAtAscending() {
			// given
			var third = save(BASE.plusSeconds(30), ConnectionState.DISCONNECTED);
			var first = save(BASE.plusSeconds(10), ConnectionState.NORMAL);
			var second = save(BASE.plusSeconds(20), ConnectionState.DELAYED);

			// when
			var result = repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(BASE);

			// then
			assertThat(result)
				.extracting(ConnectionEvent::getId)
				.containsExactly(first.getId(), second.getId(), third.getId());
		}

		@DisplayName("changedAt이 같으면 id 오름차순으로 반환한다.")
		@Test
		void ordersByIdAscendingWhenChangedAtTies() {
			// given
			var first = save(BASE, ConnectionState.NORMAL);
			var second = save(BASE, ConnectionState.DELAYED);
			var third = save(BASE, ConnectionState.DISCONNECTED);

			// when
			var result = repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(BASE);

			// then
			assertThat(result)
				.extracting(ConnectionEvent::getId)
				.containsExactly(first.getId(), second.getId(), third.getId());
		}
	}

	@Nested
	@DisplayName("findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc")
	class FindBefore {

		@DisplayName("from 이전 데이터가 없으면 빈 값을 반환한다.")
		@Test
		void returnsEmptyWhenNothingBefore() {
			// given
			save(BASE, ConnectionState.NORMAL);
			save(BASE.plusSeconds(10), ConnectionState.DELAYED);

			// when
			var result = repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(BASE);

			// then
			assertThat(result).isEmpty();
		}

		@DisplayName("from과 같은 시각은 제외하고 가장 가까운 이전 이벤트를 반환한다.")
		@Test
		void returnsClosestStrictlyBefore() {
			// given
			save(BASE.minusSeconds(60), ConnectionState.NORMAL);
			var closest = save(BASE.minusSeconds(5), ConnectionState.DISCONNECTED);
			save(BASE, ConnectionState.DELAYED);

			// when
			var result = repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(BASE);

			// then
			assertThat(result).isPresent();
			assertThat(result.get().getId()).isEqualTo(closest.getId());
		}

		@DisplayName("가장 가까운 시각이 같으면 id가 가장 큰 이벤트를 반환한다.")
		@Test
		void returnsLargestIdWhenChangedAtTies() {
			// given
			var tieTime = BASE.minusSeconds(5);
			save(tieTime, ConnectionState.NORMAL);
			var last = save(tieTime, ConnectionState.DISCONNECTED);

			// when
			var result = repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(BASE);

			// then
			assertThat(result).isPresent();
			assertThat(result.get().getId()).isEqualTo(last.getId());
		}
	}
}
