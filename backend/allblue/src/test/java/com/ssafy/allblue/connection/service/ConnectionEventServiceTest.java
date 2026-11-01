package com.ssafy.allblue.connection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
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
import org.springframework.context.ApplicationEventPublisher;

import com.ssafy.allblue.connection.dto.response.ConnectionState;
import com.ssafy.allblue.connection.dto.response.ConnectionTimelineResponse.Segment;
import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.connection.event.ConnectionStateChangedEvent;
import com.ssafy.allblue.connection.repository.ConnectionEventRepository;
import com.ssafy.allblue.support.MutableClock;
import com.ssafy.allblue.support.TestProperties;

@ExtendWith(MockitoExtension.class)
class ConnectionEventServiceTest {

	static final Instant START = Instant.parse("2026-10-10T09:00:00.000Z");

	@Mock
	ConnectionEventRepository repository;

	@Mock
	ApplicationEventPublisher publisher;

	MutableClock clock;
	ConnectionEventService service;

	@BeforeEach
	void setup() {
		clock = new MutableClock(START);
		var properties = TestProperties.mqtt();
		var calculator = new ConnectionSummaryCalculator();
		var segmentBuilder = new ConnectionEventSegmentBuilder();
		service = new ConnectionEventService(
			repository, calculator, segmentBuilder, clock, properties, publisher
		);
	}

	@Nested
	@DisplayName("getCurrentConnectionWithRobot")
	class GetCurrentConnectionWithRobot {

		@DisplayName("DB의 마지막 연결 이벤트가 같은 이름의 ConnectionState로 변환된다.")
		@ParameterizedTest
		@EnumSource(ConnectionEvent.State.class)
		void mapsEveryStateToDtoState(ConnectionEvent.State state) {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(START, state)));

			// when
			var latest = service.getCurrentConnectionWithRobot();

			// then
			assertThat(latest.state().name()).isEqualTo(state.name());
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
			assertThat(latest.state()).isEqualTo(ConnectionState.UNKNOWN);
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
	@DisplayName("getConnectionSummary")
	class GetConnectionSummary {

		static final Duration WINDOW = Duration.ofHours(24);

		@DisplayName("현재 시각에서 24시간 전을 기준으로 이벤트와 직전 이벤트를 조회한다.")
		@Test
		void queriesWithWindowStartedTwentyFourHoursAgo() {
			// given
			var from = START.minus(WINDOW);

			// when
			service.getConnectionSummary();

			// then
			var eventsCaptor = ArgumentCaptor.forClass(Instant.class);
			var beforeCaptor = ArgumentCaptor.forClass(Instant.class);
			then(repository).should()
				.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(eventsCaptor.capture());
			then(repository).should()
				.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(beforeCaptor.capture());
			assertThat(eventsCaptor.getValue()).isEqualTo(from);
			assertThat(beforeCaptor.getValue()).isEqualTo(from);
		}

		@DisplayName("연결 이벤트가 하나도 없으면 가동률과 마지막 끊김은 null이고 끊김 횟수는 0이다.")
		@Test
		void returnsEmptySummaryWhenNoEvents() {
			// given
			var from = START.minus(WINDOW);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of());
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.empty());

			// when
			var summary = service.getConnectionSummary();

			// then
			assertThat(summary.uptimeRatio()).isNull();
			assertThat(summary.disconnectCount()).isZero();
			assertThat(summary.avgDisconnectMs()).isZero();
			assertThat(summary.maxDisconnectMs()).isZero();
			assertThat(summary.lastDisconnect()).isNull();
		}

		@DisplayName("끝난 끊김이 있으면 요약과 마지막 끊김(ongoing=false)을 응답한다.")
		@Test
		void returnsSummaryWithFinishedDisconnection() {
			// given
			var from = START.minus(WINDOW);
			var disconnectedAt = START.minusSeconds(100);
			var recoveredAt = START.minusSeconds(40);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of(
					ConnectionEvent.of(disconnectedAt, ConnectionEvent.State.DISCONNECTED),
					ConnectionEvent.of(recoveredAt, ConnectionEvent.State.NORMAL)));
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.of(ConnectionEvent.of(
					from.minusSeconds(3600), ConnectionEvent.State.NORMAL)));

			// when
			var summary = service.getConnectionSummary();

			// then
			// 24시간(86,400,000ms) 중 60,000ms 끊김
			assertThat(summary.uptimeRatio())
				.isCloseTo(1.0 - 60_000.0 / 86_400_000.0, within(1e-9));
			assertThat(summary.disconnectCount()).isEqualTo(1);
			assertThat(summary.avgDisconnectMs()).isEqualTo(60_000L);
			assertThat(summary.maxDisconnectMs()).isEqualTo(60_000L);
			assertThat(summary.lastDisconnect().startedAt()).isEqualTo(disconnectedAt);
			assertThat(summary.lastDisconnect().ongoing()).isFalse();
		}

		@DisplayName("진행 중인 끊김이면 now까지의 길이로 계산하고 ongoing=true를 응답한다.")
		@Test
		void returnsSummaryWithOngoingDisconnection() {
			// given
			var from = START.minus(WINDOW);
			var disconnectedAt = START.minusSeconds(30);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of(
					ConnectionEvent.of(disconnectedAt, ConnectionEvent.State.DISCONNECTED)));
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.of(ConnectionEvent.of(
					from.minusSeconds(3600), ConnectionEvent.State.NORMAL)));

			// when
			var summary = service.getConnectionSummary();

			// then
			assertThat(summary.disconnectCount()).isEqualTo(1);
			assertThat(summary.avgDisconnectMs()).isEqualTo(30_000L);
			assertThat(summary.lastDisconnect().startedAt()).isEqualTo(disconnectedAt);
			assertThat(summary.lastDisconnect().ongoing()).isTrue();
		}

		@DisplayName("윈도우 이전에 시작된 끊김은 윈도우 시작부터의 길이로 계산한다.")
		@Test
		void clipsDisconnectionStartedBeforeWindow() {
			// given
			var from = START.minus(WINDOW);
			var recoveredAt = from.plusSeconds(10);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of(
					ConnectionEvent.of(recoveredAt, ConnectionEvent.State.NORMAL)));
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.of(ConnectionEvent.of(
					from.minusSeconds(3600), ConnectionEvent.State.DISCONNECTED)));

			// when
			var summary = service.getConnectionSummary();

			// then
			assertThat(summary.disconnectCount()).isEqualTo(1);
			assertThat(summary.maxDisconnectMs()).isEqualTo(10_000L);
			assertThat(summary.lastDisconnect().startedAt()).isEqualTo(from);
			assertThat(summary.lastDisconnect().ongoing()).isFalse();
		}

		@DisplayName("끊김이 여러 번이면 횟수, 평균, 최장을 각각 응답하고 마지막 끊김은 가장 늦은 끊김이다.")
		@Test
		void returnsAverageAndMaxSeparatelyWithMultipleDisconnections() {
			// given
			var from = START.minus(WINDOW);
			var firstDisconnectedAt = START.minusSeconds(100);
			var recoveredAt = START.minusSeconds(90);
			var lastDisconnectedAt = START.minusSeconds(30);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of(
					ConnectionEvent.of(firstDisconnectedAt, ConnectionEvent.State.DISCONNECTED),
					ConnectionEvent.of(recoveredAt, ConnectionEvent.State.NORMAL),
					ConnectionEvent.of(lastDisconnectedAt, ConnectionEvent.State.DISCONNECTED)));
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.of(ConnectionEvent.of(
					from.minusSeconds(3600), ConnectionEvent.State.NORMAL)));

			// when
			var summary = service.getConnectionSummary();

			// then
			// 끊김 10초(끝남) + 30초(진행 중)
			assertThat(summary.disconnectCount()).isEqualTo(2);
			assertThat(summary.avgDisconnectMs()).isEqualTo(20_000L);
			assertThat(summary.maxDisconnectMs()).isEqualTo(30_000L);
			assertThat(summary.lastDisconnect().startedAt()).isEqualTo(lastDisconnectedAt);
			assertThat(summary.lastDisconnect().ongoing()).isTrue();
		}
	}

	@Nested
	@DisplayName("getConnectionTimeline")
	class GetConnectionTimeline {

		static final Duration WINDOW = Duration.ofHours(24);

		@DisplayName("윈도우는 현재 시각에서 24시간 전부터 현재 시각까지이다.")
		@Test
		void returnsWindowFromTwentyFourHoursAgoToNow() {
			// given
			var from = START.minus(WINDOW);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of());
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.empty());

			// when
			var timeline = service.getConnectionTimeline();

			// then
			assertThat(timeline.windowStart()).isEqualTo(from);
			assertThat(timeline.windowEnd()).isEqualTo(START);
		}

		@DisplayName("연결 이벤트가 하나도 없으면 윈도우 시작부터 진행 중인 UNKNOWN 구간 하나를 응답한다.")
		@Test
		void returnsSingleUnknownSegmentWhenNoEvents() {
			// given
			var from = START.minus(WINDOW);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of());
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.empty());

			// when
			var timeline = service.getConnectionTimeline();

			// then
			assertThat(timeline.segments()).containsExactly(
				new Segment(ConnectionState.UNKNOWN, from, null));
		}

		@DisplayName("윈도우 이전의 마지막 이벤트 상태로 시작하고, 구간 시작은 이벤트 시각이 아니라 윈도우 시작이다.")
		@Test
		void startsFirstSegmentAtWindowStartWithBeforeEventState() {
			// given
			var from = START.minus(WINDOW);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of());
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.of(ConnectionEvent.of(
					from.minusSeconds(3600), ConnectionEvent.State.DISCONNECTED)));

			// when
			var timeline = service.getConnectionTimeline();

			// then
			assertThat(timeline.segments()).containsExactly(
				new Segment(ConnectionState.DISCONNECTED, from, null));
		}

		@DisplayName("직전 이벤트가 없고 첫 이벤트가 윈도우 시작보다 뒤면 앞부분을 UNKNOWN 구간으로 채운다.")
		@Test
		void fillsLeadingGapWithUnknownWhenNoBeforeEvent() {
			// given
			var from = START.minus(WINDOW);
			var firstEventAt = from.plusSeconds(600);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of(
					ConnectionEvent.of(firstEventAt, ConnectionEvent.State.NORMAL)));
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.empty());

			// when
			var timeline = service.getConnectionTimeline();

			// then
			assertThat(timeline.segments()).containsExactly(
				new Segment(ConnectionState.UNKNOWN, from, firstEventAt),
				new Segment(ConnectionState.NORMAL, firstEventAt, null));
		}

		@DisplayName("이벤트마다 구간이 나뉘고 각 상태가 응답 상태로 변환되며 마지막 구간만 end가 null이다.")
		@Test
		void splitsSegmentsAtEachEventAndMapsEveryState() {
			// given
			var from = START.minus(WINDOW);
			var normalAt = from.plusSeconds(100);
			var delayedAt = from.plusSeconds(200);
			var unknownAt = from.plusSeconds(300);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of(
					ConnectionEvent.of(normalAt, ConnectionEvent.State.NORMAL),
					ConnectionEvent.of(delayedAt, ConnectionEvent.State.DELAYED),
					ConnectionEvent.of(unknownAt, ConnectionEvent.State.UNKNOWN)));
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.of(ConnectionEvent.of(
					from.minusSeconds(3600), ConnectionEvent.State.DISCONNECTED)));

			// when
			var timeline = service.getConnectionTimeline();

			// then
			assertThat(timeline.segments()).containsExactly(
				new Segment(ConnectionState.DISCONNECTED, from, normalAt),
				new Segment(ConnectionState.NORMAL, normalAt, delayedAt),
				new Segment(ConnectionState.DELAYED, delayedAt, unknownAt),
				new Segment(ConnectionState.UNKNOWN, unknownAt, null));
		}

		@DisplayName("구간은 끊김 없이 이어지고 처음은 windowStart에서 시작한다.")
		@Test
		void segmentsCoverWindowWithoutGap() {
			// given
			var from = START.minus(WINDOW);
			given(repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from))
				.willReturn(List.of(
					ConnectionEvent.of(from.plusSeconds(10), ConnectionEvent.State.DELAYED),
					ConnectionEvent.of(from.plusSeconds(25), ConnectionEvent.State.DISCONNECTED),
					ConnectionEvent.of(from.plusSeconds(90), ConnectionEvent.State.NORMAL)));
			given(repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from))
				.willReturn(Optional.of(ConnectionEvent.of(
					from.minusSeconds(60), ConnectionEvent.State.NORMAL)));

			// when
			var timeline = service.getConnectionTimeline();

			// then
			var segments = timeline.segments();
			assertThat(segments.getFirst().start()).isEqualTo(timeline.windowStart());
			for (int i = 0; i < segments.size() - 1; i++) {
				assertThat(segments.get(i).end()).isEqualTo(segments.get(i + 1).start());
			}
			assertThat(segments.getLast().end()).isNull();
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
			then(publisher).should(never()).publishEvent(any(Object.class));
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

		@DisplayName("상태가 바뀌어 저장하면 바뀐 상태와 시각으로 연결 상태 변경 이벤트를 발행한다.")
		@Test
		void publishesChangedEventAfterSave() {
			// given
			given(repository.findTop1ByOrderByChangedAtDescIdDesc())
				.willReturn(Optional.of(ConnectionEvent.of(
					START, ConnectionEvent.State.NORMAL)));
			service.onHeartbeat();
			clock.advance(Duration.ofMillis(3_001));

			// when
			service.evaluateState();

			// then
			then(publisher).should()
				.publishEvent(new ConnectionStateChangedEvent(ConnectionEvent.State.DELAYED, START.plusSeconds(3)));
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

		@DisplayName("같은 상태가 이어지면 처음 한 번만 저장한다.")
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
			then(publisher).should().publishEvent(any(ConnectionStateChangedEvent.class));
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
			// 저장에 실패한 첫 호출에서는 이벤트를 발행하지 않는다
			then(publisher).should().publishEvent(any(ConnectionStateChangedEvent.class));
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
