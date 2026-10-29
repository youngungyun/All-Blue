package com.ssafy.allblue.connection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.connection.dto.response.ConnectionStatus;
import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.connection.repository.ConnectionEventRepository;
import com.ssafy.allblue.support.MutableClock;
import com.ssafy.allblue.support.TestProperties;

@ExtendWith(MockitoExtension.class)
class ConnectionEventServiceTest {

	static final Instant START = Instant.parse("2026-10-10T09:00:00.000Z");

	@Mock
	ConnectionEventRepository repository;

	MutableClock clock;
	ConnectionEventService service;

	@BeforeEach
	void setup() {
		clock = new MutableClock(START);
		var properties = TestProperties.mqtt();
		service = new ConnectionEventService(
			repository, clock, properties
		);
	}

	@DisplayName("DB의 마지막 연결 이벤트가 같은 이름의 ConnectionStatus로 변환된다.")
	@ParameterizedTest
	@EnumSource(ConnectionEvent.State.class)
	void mapsEveryStateToStatus(ConnectionEvent.State state) {
		// given
		given(repository.findTop1ByOrderByChangedAtDescIdDesc())
			.willReturn(Optional.of(ConnectionEvent.of(START, state)));

		// when
		var latest = service.getCurrentConnectionWithRobot();

		// then
		assertThat(latest.status().name()).isEqualTo(state.name());
	}

	@DisplayName("DB에 저장된 연결 이벤트가 없으면 UNKNOWN과 null을 반환한다.")
	@Test
	void returnsUnknownAndNullWhenTableIsEmpty() {
		// given
		given(repository.findTop1ByOrderByChangedAtDescIdDesc())
			.willReturn(Optional.empty());

		// when
		var latest = service.getCurrentConnectionWithRobot();

		// then
		assertThat(latest.status()).isEqualTo(ConnectionStatus.UNKNOWN);
		assertThat(latest.sinceLastHeartbeatMs()).isNull();
	}

	@DisplayName("heartbeat를 받은 적이 없으면 sinceLastHeartbeat는 null을 반환한다.")
	@Test
	void returnsNullNeverReceiveHeartbeat() {
		// given
		given(repository.findTop1ByOrderByChangedAtDescIdDesc())
			.willReturn(Optional.of(ConnectionEvent.of(
				START, ConnectionEvent.State.NORMAL
			)));

		// when
		var latest = service.getCurrentConnectionWithRobot();

		// then
		assertThat(latest.sinceLastHeartbeatMs()).isNull();
	}

	@DisplayName("경과 시간이 음수가 되면 0을 반환한다.")
	@Test
	void returnsZeroIfWhenElapsedIsNegative() {
		// given
		given(repository.findTop1ByOrderByChangedAtDescIdDesc())
			.willReturn(Optional.of(ConnectionEvent.of(
				START, ConnectionEvent.State.NORMAL
			)));
		service.onHeartbeat();
		clock.advance(Duration.ofDays(-1L));

		// when
		var latest = service.getCurrentConnectionWithRobot();

		// then
		assertThat(latest.sinceLastHeartbeatMs()).isZero();
	}
}
