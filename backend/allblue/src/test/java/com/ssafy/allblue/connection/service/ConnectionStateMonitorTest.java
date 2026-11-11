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
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import com.ssafy.allblue.common.domain.ConnectionState;
import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.connection.event.ConnectionStateChangedEvent;
import com.ssafy.allblue.connection.event.HeartbeatReceivedEvent;
import com.ssafy.allblue.connection.repository.ConnectionEventRepository;
import com.ssafy.allblue.support.MutableClock;
import com.ssafy.allblue.support.TestProperties;

@ExtendWith(MockitoExtension.class)
class ConnectionStateMonitorTest {

	static final Instant START = Instant.parse("2026-10-10T09:00:00.000Z");

	@Mock
	ConnectionEventRepository repository;

	@Mock
	ApplicationEventPublisher publisher;

	MutableClock clock;
	ConnectionStateMonitor monitor;

	@BeforeEach
	void setup() {
		clock = new MutableClock(START);
		monitor = new ConnectionStateMonitor(publisher, repository, clock, TestProperties.mqtt());
	}

	@Nested
	@DisplayName("onHeartbeat")
	class OnHeartbeat {

		@DisplayName("받은 시각으로 heartbeat 수신 이벤트를 발행한다.")
		@Test
		void publishesHeartbeatReceived() {
			// when
			monitor.onHeartbeat();

			// then
			then(publisher).should().publishEvent(new HeartbeatReceivedEvent(START));
		}
	}

	@Nested
	@DisplayName("getSinceLastHeartbeatMs")
	class GetSinceLastHeartbeatMs {

		@DisplayName("heartbeat를 받은 적이 없으면 null을 반환한다.")
		@Test
		void returnsNullWhenNeverReceivedHeartbeat() {
			// when
			var sinceLastHeartbeatMs = monitor.getSinceLastHeartbeatMs();

			// then
			assertThat(sinceLastHeartbeatMs).isNull();
		}

		@DisplayName("마지막 heartbeat 이후 지난 시간을 밀리초로 반환한다.")
		@Test
		void returnsElapsedMillisSinceLastHeartbeat() {
			// given
			monitor.onHeartbeat();
			clock.advance(Duration.ofMillis(1_500));

			// when
			var sinceLastHeartbeatMs = monitor.getSinceLastHeartbeatMs();

			// then
			assertThat(sinceLastHeartbeatMs).isEqualTo(1_500L);
		}

		@DisplayName("경과 시간이 음수가 되면 0을 반환한다.")
		@Test
		void returnsZeroWhenElapsedIsNegative() {
			// given
			monitor.onHeartbeat();
			clock.advance(Duration.ofDays(-1L));

			// when
			var sinceLastHeartbeatMs = monitor.getSinceLastHeartbeatMs();

			// then
			assertThat(sinceLastHeartbeatMs).isZero();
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
			monitor.evaluateState();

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
			monitor.evaluateState();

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
			monitor.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionState.DISCONNECTED);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(6));
		}

		@DisplayName("마지막 heartbeat와 현재 시간이 정확히 delayed threshold만큼 차이 나면 변경하지 않는다.")
		@Test
		void doesNotSaveExactlyDelayedThreshold() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionState.NORMAL)));
			monitor.onHeartbeat();
			clock.advance(Duration.ofSeconds(3));

			// when
			monitor.evaluateState();

			// then
			then(repository).should(never()).save(any());
			then(publisher).should(never()).publishEvent(any(ConnectionStateChangedEvent.class));
		}

		@DisplayName("마지막 heartbeat와 현재 시간의 차이가 delayed threshold보다 크면 DELAYED로 변경한다.")
		@Test
		void savesDelayedAfterDelayedThreshold() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionState.NORMAL)));
			monitor.onHeartbeat();
			clock.advance(Duration.ofMillis(3_001));

			// when
			monitor.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionState.DELAYED);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(3));
		}

		@DisplayName("상태가 바뀌어 저장하면 바뀐 상태와 시각으로 연결 상태 변경 이벤트를 발행한다.")
		@Test
		void publishesChangedEventAfterSave() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionState.NORMAL)));
			monitor.onHeartbeat();
			clock.advance(Duration.ofMillis(3_001));

			// when
			monitor.evaluateState();

			// then
			then(publisher).should()
				.publishEvent(new ConnectionStateChangedEvent(ConnectionState.DELAYED, START.plusSeconds(3)));
		}

		@DisplayName("마지막 heartbeat와 현재 시간이 정확히 disconnected threshold만큼 차이 나면 DELAYED로 변경한다.")
		@Test
		void savesDelayedExactlyDisconnectedThreshold() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionState.NORMAL)));
			monitor.onHeartbeat();
			clock.advance(Duration.ofSeconds(6));

			// when
			monitor.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionState.DELAYED);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(3));
		}

		@DisplayName("마지막 heartbeat와 현재 시간의 차이가 disconnected threshold보다 크면 DISCONNECTED로 변경한다.")
		@Test
		void savesDisconnectedAfterDisconnectedThreshold() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionState.NORMAL)));
			monitor.onHeartbeat();
			clock.advance(Duration.ofMillis(6_001));

			// when
			monitor.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionState.DISCONNECTED);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(6));
		}

		@DisplayName("DISCONNECTED 상태에서 heartbeat를 받으면 NORMAL과 현재 heartbeat 시간으로 저장한다.")
		@Test
		void savesNormalWhenHeartbeatArrivedAfterDisconnected() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionState.DISCONNECTED
				)));
			clock.advance(Duration.ofSeconds(30));
			monitor.onHeartbeat();

			// when
			monitor.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState())
				.isEqualTo(ConnectionState.NORMAL);
			assertThat(captor.getValue().getChangedAt())
				.isEqualTo(START.plusSeconds(30));
		}

		@DisplayName("같은 상태가 이어지면 처음 한 번만 저장한다.")
		@ParameterizedTest
		@CsvSource({
			"NORMAL, 0",
			"DELAYED, 3001",
			"DISCONNECTED, 6001"
		})
		void doesNotSaveWhenStateIsUnchanged(
			ConnectionState state, long elapsedMs
		) {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.empty());
			monitor.onHeartbeat();
			clock.advance(Duration.ofMillis(elapsedMs));

			// when
			monitor.evaluateState();
			clock.advance(Duration.ofMillis(100));
			monitor.evaluateState();

			// then
			var captor = ArgumentCaptor.forClass(ConnectionEvent.class);
			then(repository).should().save(captor.capture());
			assertThat(captor.getValue().getState()).isEqualTo(state);
			then(publisher).should().publishEvent(any(ConnectionStateChangedEvent.class));
		}

		@DisplayName("currentState는 최초 한 번만 DB를 호출하여 가져온다.")
		@Test
		void callRepositoryOnce() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.empty());
			monitor.onHeartbeat();

			// when
			for (int i = 1; i <= 10; i++) {
				clock.advance(Duration.ofSeconds(i));
				monitor.evaluateState();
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
			monitor.onHeartbeat();
			clock.advance(Duration.ofMillis(100));

			// when & then
			assertThatThrownBy(monitor::evaluateState)
				.isInstanceOf(IllegalStateException.class);
			monitor.evaluateState();

			then(repository).should(times(2)).save(any());
			// 저장에 실패한 첫 호출에서는 이벤트를 발행하지 않는다
			then(publisher).should().publishEvent(any(ConnectionStateChangedEvent.class));
		}

		@DisplayName("DB의 마지막이 DISCONNECTED이고 heartbeat가 없으면 6초가 지나도 다시 저장하지 않는다.")
		@Test
		void doesNotSaveAgainWhenAlreadyDisconnectedAfterRestart() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START.minusSeconds(60), ConnectionState.DISCONNECTED)));
			clock.advance(Duration.ofMillis(6_001));

			// when
			monitor.evaluateState();

			// then
			then(repository).should(never()).save(any());
		}
	}
}
