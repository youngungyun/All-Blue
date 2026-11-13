package com.ssafy.allblue.mock.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyFloat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.scheduling.TaskScheduler;

import com.ssafy.allblue.collection.service.CollectionService;
import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.config.properties.MockProperties;
import com.ssafy.allblue.connection.service.ConnectionStateMonitor;
import com.ssafy.allblue.robot.service.RobotStateService;
import com.ssafy.allblue.support.MutableClock;

/**
 * 스케줄러는 mock으로 두고 등록된 작업을 직접 실행해, 주기마다 하는 일과 시작·정지 규칙을 확인한다.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class MockSimulatorTest {

	static final Instant NOW = Instant.parse("2026-10-19T00:35:00Z");
	static final Duration MAX_DURATION = Duration.ofMinutes(30);

	@Mock
	TaskScheduler scheduler;

	@Mock
	ConnectionStateMonitor monitor;

	@Mock
	RobotStateService robotStateService;

	@Mock
	CollectionService collectionService;

	@Mock
	MockImageUploader imageUploader;

	MockSimulator simulator;

	/** 등록 순서대로: heartbeat, state, collection, 자동 종료 */
	List<Runnable> tasks = new ArrayList<>();
	List<ScheduledFuture<?>> futures = new ArrayList<>();

	@BeforeEach
	void setup() {
		simulator = new MockSimulator(scheduler, new MutableClock(NOW),
			new MockProperties(MAX_DURATION), monitor, robotStateService, collectionService,
			imageUploader);
		given(scheduler.scheduleAtFixedRate(any(Runnable.class), any(Duration.class)))
			.willAnswer(invocation -> register(invocation.getArgument(0)));
		given(scheduler.scheduleAtFixedRate(any(Runnable.class), any(Instant.class), any(Duration.class)))
			.willAnswer(invocation -> register(invocation.getArgument(0)));
		given(scheduler.schedule(any(Runnable.class), any(Instant.class)))
			.willAnswer(invocation -> register(invocation.getArgument(0)));
	}

	ScheduledFuture<?> register(Runnable task) {
		tasks.add(task);
		ScheduledFuture<?> future = mock(ScheduledFuture.class);
		futures.add(future);
		return future;
	}

	Runnable heartbeat() {
		return tasks.get(0);
	}

	Runnable state() {
		return tasks.get(1);
	}

	Runnable collection() {
		return tasks.get(2);
	}

	Runnable expire() {
		return tasks.get(3);
	}

	@DisplayName("시작하면 heartbeat 1초, 상태 0.5초, 수거는 고른 간격으로 3초 뒤부터 등록하고 최대 시간 뒤 종료를 예약한다.")
	@Test
	void schedulesTasks() {
		// when
		var response = simulator.start(MockCollectionInterval.NORMAL);

		// then
		then(scheduler).should().scheduleAtFixedRate(any(Runnable.class), eq(Duration.ofSeconds(1)));
		then(scheduler).should().scheduleAtFixedRate(any(Runnable.class), eq(Duration.ofMillis(500)));
		then(scheduler).should().scheduleAtFixedRate(any(Runnable.class), eq(NOW.plusSeconds(3)),
			eq(Duration.ofSeconds(30)));
		then(scheduler).should().schedule(any(Runnable.class), eq(NOW.plus(MAX_DURATION)));
		assertThat(response.running()).isTrue();
		assertThat(response.collectionInterval()).isEqualTo(MockCollectionInterval.NORMAL);
		assertThat(response.startedAt()).isEqualTo(NOW);
		assertThat(response.endsAt()).isEqualTo(NOW.plus(MAX_DURATION));
	}

	@DisplayName("간격 프리셋은 10초, 30초, 1분이다.")
	@Test
	void intervalPresets() {
		assertThat(MockCollectionInterval.FAST.getPeriod()).isEqualTo(Duration.ofSeconds(10));
		assertThat(MockCollectionInterval.NORMAL.getPeriod()).isEqualTo(Duration.ofSeconds(30));
		assertThat(MockCollectionInterval.SLOW.getPeriod()).isEqualTo(Duration.ofMinutes(1));
	}

	@DisplayName("heartbeat 작업은 연결 상태 모니터에 heartbeat를 알린다.")
	@Test
	void heartbeatNotifiesMonitor() {
		// given
		simulator.start(MockCollectionInterval.FAST);

		// when
		heartbeat().run();
		heartbeat().run();

		// then
		then(monitor).should(times(2)).onHeartbeat();
		assertThat(simulator.status().counts().heartbeat()).isEqualTo(2);
	}

	@DisplayName("상태 작업은 현재 시각으로 로봇 상태를 저장한다.")
	@Test
	void stateRecordsRobotState() {
		// given
		simulator.start(MockCollectionInterval.FAST);

		// when
		state().run();

		// then
		then(robotStateService).should()
			.record(eq(NOW), anyFloat(), any(Quaternion.class), any(RcCommand.class));
		assertThat(simulator.status().counts().state()).isEqualTo(1);
	}

	@DisplayName("수거 작업은 이미지를 먼저 올리고 같은 event_id로 수거 기록을 저장한다.")
	@Test
	void collectionUploadsImageThenRecords() {
		// given
		simulator.start(MockCollectionInterval.FAST);
		var eventIds = ArgumentCaptor.forClass(UUID.class);
		var species = ArgumentCaptor.forClass(Species.class);

		// when
		collection().run();

		// then
		var order = inOrder(imageUploader, collectionService);
		order.verify(imageUploader).upload(eventIds.capture(), species.capture());
		order.verify(collectionService).record(eq(eventIds.getValue()), eq(NOW), eq(species.getValue()), anyFloat());
		assertThat(simulator.status().counts().collection()).isEqualTo(1);
	}

	@DisplayName("작업 하나가 실패해도 예외를 밖으로 던지지 않고 다음 주기에 다시 실행된다.")
	@Test
	void tickFailureDoesNotEscape() {
		// given
		simulator.start(MockCollectionInterval.FAST);
		willThrow(new IllegalStateException("db down"))
			.willDoNothing()
			.given(robotStateService).record(any(), any(), any(), any());

		// when & then
		assertThatCode(() -> state().run()).doesNotThrowAnyException();
		state().run();
		assertThat(simulator.status().counts().state()).isEqualTo(1);
	}

	@DisplayName("같은 종류의 이전 작업이 아직 실행 중이면 이번 주기는 건너뛴다.")
	@Test
	void skipsTickWhilePreviousRunning() {
		// given: 상태 저장 도중에 다음 주기가 시작된다.
		simulator.start(MockCollectionInterval.FAST);
		willAnswer(invocation -> {
			state().run();
			return null;
		}).willDoNothing().given(robotStateService).record(any(), any(), any(), any());

		// when
		state().run();

		// then
		then(robotStateService).should(times(1)).record(any(), any(), any(), any());
		assertThat(simulator.status().counts().state()).isEqualTo(1);
	}

	@DisplayName("다른 종류의 작업은 실행 중이어도 건너뛰지 않는다.")
	@Test
	void otherKindsRunWhileOneIsRunning() {
		// given: 수거 이미지 업로드 도중에 heartbeat 주기가 온다.
		simulator.start(MockCollectionInterval.FAST);
		given(imageUploader.upload(any(), any())).willAnswer(invocation -> {
			heartbeat().run();
			return true;
		});

		// when
		collection().run();

		// then
		then(monitor).should().onHeartbeat();
		then(collectionService).should().record(any(), any(), any(), anyFloat());
	}

	@DisplayName("작업이 실패한 뒤에도 같은 종류의 다음 주기는 건너뛰지 않는다.")
	@Test
	void runningFlagResetsAfterFailure() {
		// given
		simulator.start(MockCollectionInterval.FAST);
		willThrow(new IllegalStateException("monitor down"))
			.willDoNothing()
			.given(monitor).onHeartbeat();
		heartbeat().run();

		// when
		heartbeat().run();

		// then
		then(monitor).should(times(2)).onHeartbeat();
		assertThat(simulator.status().counts().heartbeat()).isEqualTo(1);
	}

	@DisplayName("정지한 뒤에 늦게 실행된 작업은 아무것도 만들지 않는다.")
	@Test
	void stoppedRunTicksDoNothing() {
		// given
		simulator.start(MockCollectionInterval.FAST);
		var heartbeat = heartbeat();
		var state = state();
		var collection = collection();
		simulator.stop();

		// when
		heartbeat.run();
		state.run();
		collection.run();

		// then
		then(monitor).should(never()).onHeartbeat();
		then(robotStateService).should(never()).record(any(), any(), any(), any());
		then(imageUploader).should(never()).upload(any(), any());
		then(collectionService).should(never()).record(any(), any(), any(), any());
	}

	@DisplayName("수거 이미지를 올리는 사이 정지하면 수거 기록을 저장하지 않는다.")
	@Test
	void stopDuringUploadSkipsRecord() {
		// given
		simulator.start(MockCollectionInterval.FAST);
		given(imageUploader.upload(any(), any())).willAnswer(invocation -> {
			simulator.stop();
			return true;
		});

		// when
		collection().run();

		// then
		then(collectionService).should(never()).record(any(), any(), any(), any());
		assertThat(simulator.status().running()).isFalse();
	}

	@DisplayName("다시 시작하면 이전 실행의 늦은 작업은 새 실행에 데이터를 만들지 않는다.")
	@Test
	void previousRunTicksDoNothingAfterRestart() {
		// given
		simulator.start(MockCollectionInterval.FAST);
		var oldHeartbeat = heartbeat();
		simulator.start(MockCollectionInterval.SLOW);

		// when
		oldHeartbeat.run();

		// then
		then(monitor).should(never()).onHeartbeat();
		assertThat(simulator.status().counts().heartbeat()).isZero();
	}

	@DisplayName("실행 중에 다시 시작하면 이전 작업을 취소하고 새 간격으로 처음부터 시작한다.")
	@Test
	void restartsWithNewInterval() {
		// given
		simulator.start(MockCollectionInterval.FAST);
		heartbeat().run();
		var previous = List.copyOf(futures);

		// when
		var response = simulator.start(MockCollectionInterval.SLOW);

		// then
		previous.forEach(future -> then(future).should().cancel(false));
		assertThat(response.running()).isTrue();
		assertThat(response.collectionInterval()).isEqualTo(MockCollectionInterval.SLOW);
		assertThat(response.counts().heartbeat()).isZero();
		then(scheduler).should().scheduleAtFixedRate(any(Runnable.class), eq(NOW.plusSeconds(3)),
			eq(Duration.ofMinutes(1)));
	}

	@DisplayName("정지하면 등록한 작업을 모두 취소하고, 다시 시작할 수 있다.")
	@Test
	void stopCancelsTasks() {
		// given
		simulator.start(MockCollectionInterval.FAST);

		// when
		var response = simulator.stop();

		// then
		assertThat(response.running()).isFalse();
		assertThat(response.counts().heartbeat()).isZero();
		futures.forEach(future -> then(future).should().cancel(false));
		assertThatCode(() -> simulator.start(MockCollectionInterval.FAST)).doesNotThrowAnyException();
	}

	@DisplayName("실행 중이 아닐 때 정지해도 성공한다.")
	@Test
	void stopWhenStoppedIsNoop() {
		// when
		var response = simulator.stop();

		// then
		assertThat(response.running()).isFalse();
	}

	@DisplayName("최대 시간이 지나면 스스로 멈춘다.")
	@Test
	void expiresAfterMaxDuration() {
		// given
		simulator.start(MockCollectionInterval.FAST);

		// when
		expire().run();

		// then
		assertThat(simulator.status().running()).isFalse();
	}

	@DisplayName("이전 실행의 자동 종료 작업은 새로 시작한 실행을 멈추지 않는다.")
	@Test
	void staleExpiryDoesNotStopNewRun() {
		// given
		simulator.start(MockCollectionInterval.FAST);
		var oldExpire = expire();
		simulator.stop();
		simulator.start(MockCollectionInterval.SLOW);

		// when
		oldExpire.run();

		// then
		assertThat(simulator.status().running()).isTrue();
		assertThat(simulator.status().collectionInterval()).isEqualTo(MockCollectionInterval.SLOW);
	}

	@DisplayName("서버가 내려갈 때 실행 중인 시뮬레이션을 멈춘다.")
	@Test
	void shutdownStops() {
		// given
		simulator.start(MockCollectionInterval.FAST);

		// when
		simulator.shutdown();

		// then
		assertThat(simulator.status().running()).isFalse();
	}
}
