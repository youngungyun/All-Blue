package com.ssafy.allblue.connection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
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
		var calculator = new ConnectionSummaryCalculator();
		var segmentBuilder = new ConnectionEventSegmentBuilder();
		service = new ConnectionEventService(
			repository, calculator, segmentBuilder, clock, properties
		);
	}

	@Nested
	@DisplayName("getCurrentConnectionWithRobot")
	class GetCurrentConnectionWithRobot {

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

	@Nested
	@DisplayName("evaluateState")
	class EvaluateState {

		@DisplayName("서버 기동 후 heartbeat를 받지 않은 상태에서 disconnected threshold 이내의 변경은 저장하지 않는다.")
		@Test
		void doesNotSaveBeforeDisconnectedThresholdWhenNoHeartbeat() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.empty());
			clock.advance(Duration.ofSeconds(5));

			// when
			service.evaluateState();

			// then
			then(repository).should(never()).save(any());
		}

		@DisplayName("서버 기동 후 heartbeat를 받지 않은 상태에서 disconnected threshold와 정확히 같을 때는 저장하지 않는다.")
		@Test
		void doesNotSaveExactlySameAsThresholdWhenNoHeartbeat() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.empty());
			clock.advance(Duration.ofMillis(6_000));

			// when
			service.evaluateState();

			// then
			then(repository).should(never()).save(any());
		}

		@DisplayName("서버 기동 후 heartbeat를 받지 않은 상태에서 disconnected threshold를 넘는 변경은 DISCONNECTED로 저장한다.")
		@Test
		void savesDisconnectedAfterDisconnectedThresholdWhenNoHeartbeat() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.empty());
			clock.advance(Duration.ofMillis(6_001));

			// when
			service.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionEvent.State.DISCONNECTED);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(6));
		}

		@DisplayName("마지막 heartbeat와 현재 시간이 정확히 delayed threshold만큼 차이 나면 변경하지 않는다.")
		@Test
		void doesNotSaveExactlyDelayedThreshold() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionEvent.State.NORMAL)));
			service.onHeartbeat();
			clock.advance(Duration.ofSeconds(3));

			// when
			service.evaluateState();

			// then
			then(repository).should(never()).save(any());
		}

		@DisplayName("마지막 heartbeat와 현재 시간의 차이가 delayed threshold보다 크면 DELAYED로 변경한다.")
		@Test
		void savesDelayedAfterDelayedThreshold() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionEvent.State.NORMAL)));
			service.onHeartbeat();
			clock.advance(Duration.ofMillis(3_001));

			// when
			service.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionEvent.State.DELAYED);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(3));
		}

		@DisplayName("마지막 heartbeat와 현재 시간이 정확히 disconnected threshold만큼 차이 나면 DELAYED로 변경한다.")
		@Test
		void savesDelayedExactlyDisconnectedThreshold() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionEvent.State.NORMAL)));
			service.onHeartbeat();
			clock.advance(Duration.ofSeconds(6));

			// when
			service.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionEvent.State.DELAYED);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(3));
		}

		@DisplayName("마지막 heartbeat와 현재 시간의 차이가 disconnected threshold보다 크면 DISCONNECTED로 변경한다.")
		@Test
		void savesDisconnectedAfterDisconnectedThreshold() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionEvent.State.NORMAL)));
			service.onHeartbeat();
			clock.advance(Duration.ofMillis(6_001));

			// when
			service.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionEvent.State.DISCONNECTED);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(6));
		}

		@DisplayName("DISCONNECTED 상태에서 heartbeat를 받으면 NORMAL과 현재 heartbeat 시간으로 저장한다.")
		@Test
		void savesNormalWhenHeartbeatArrivedAfterDisconnected() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionEvent.State.DISCONNECTED
				)));
			clock.advance(Duration.ofSeconds(30));
			service.onHeartbeat();

			// when
			service.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionEvent.State.NORMAL);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(30));
		}

		@DisplayName("®같은 상태가 이어지면 처음 한 번만 저장한다.")
		@ParameterizedTest
		@CsvSource({
			"NORMAL, 0",
			"DELAYED, 3001",
			"DISCONNECTED, 6001"
		})
		void doesNotSaveWhenStateIsUnchanged(
			ConnectionEvent.State state, long elapsedMs
		) {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.empty());
			service.onHeartbeat();
			clock.advance(Duration.ofMillis(elapsedMs));

			// when
			service.evaluateState();
			clock.advance(Duration.ofMillis(100));
			service.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState()).isEqualTo(state);
		}

		@DisplayName("currentState는 최초 한 번만 DB를 호출하여 가져온다.")
		@Test
		void callRepositoryOnce() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.empty());
			service.onHeartbeat();

			// when
			for (int i = 1; i <= 10; i++) {
				clock.advance(Duration.ofSeconds(i));
				service.evaluateState();
			}

			// then
			then(repository).should().findTop1ByOrderByChangedAtDescIdDesc();
		}

		@DisplayName("저장에 실패하면 현재 상태를 갱신하지 않아 다음 호출에서 다시 저장한다.")
		@Test
		void retriesSaveAfterFailure() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.empty());
			given(repository.save(any()))
				.willThrow(new IllegalStateException("db down"))
				.willAnswer(inv -> inv.getArgument(0));
			service.onHeartbeat();
			clock.advance(Duration.ofMillis(100));

			// when & then
			assertThatThrownBy(service::evaluateState)
				.isInstanceOf(IllegalStateException.class);
			service.evaluateState();

			then(repository).should(times(2)).save(any());
		}

		@DisplayName("DB의 마지막이 DISCONNECTED이고 heartbeat가 없으면 6초가 지나도 다시 저장하지 않는다.")
		@Test
		void doesNotSaveAgainWhenAlreadyDisconnectedAfterRestart() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START.minusSeconds(60), ConnectionEvent.State.DISCONNECTED)));
			clock.advance(Duration.ofMillis(6_001));

			// when
			service.evaluateState();

			// then
			then(repository).should(never()).save(any());
		}
	}
}
