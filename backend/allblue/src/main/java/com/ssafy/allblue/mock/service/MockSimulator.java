package com.ssafy.allblue.mock.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.SplittableRandom;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Consumer;

import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Service;

import com.ssafy.allblue.collection.service.CollectionService;
import com.ssafy.allblue.config.properties.MockProperties;
import com.ssafy.allblue.connection.service.ConnectionStateMonitor;
import com.ssafy.allblue.mock.dto.response.MockSimulationResponse;
import com.ssafy.allblue.robot.service.RobotStateService;

import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * 시연 중 로봇이 동작하지 않을 때 로봇 대신 데이터를 만들어 넣는다.
 * MQTT 브로커는 develop·main 서버가 함께 쓰므로 발행하지 않고, MQTT 핸들러가 부르는 서비스를 직접 부른다.
 * 그래서 저장, 연결 상태 판정, SSE 전송은 실제 로봇 데이터와 같은 경로를 탄다.
 *
 * <ul>
 *   <li>heartbeat: 1초마다 (연결 상태가 "정상"이 된다)</li>
 *   <li>로봇 상태: 0.5초마다 ({@link MockRobotMotion})</li>
 *   <li>수거 기록: 고른 간격마다, 시작 {@link #FIRST_COLLECTION_DELAY} 뒤 첫 기록</li>
 * </ul>
 * 한 번에 하나만 실행하고, {@code app.mock.max-duration}이 지나면 스스로 멈춘다.
 * 실행 중에 다시 시작하면 이전 실행을 멈추고 새 간격으로 처음부터 다시 시작한다.
 *
 * <p>가상 스레드 설정에서 주입되는 스케줄러({@code SimpleAsyncTaskScheduler})는 주기마다 새 스레드에 작업을 넘기고
 * 이전 실행이 끝나기를 기다리지 않는다. 그래서 DB·S3가 느릴 때 작업이 겹겹이 쌓이지 않도록 같은 종류의 작업이
 * 아직 실행 중이면 이번 주기를 건너뛴다. 또 이미 넘겨진 작업은 정지해도 끝까지 실행되므로, 실행 전에 이 실행이
 * 아직 살아 있는지 확인한다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MockSimulator {

	static final Duration HEARTBEAT_PERIOD = Duration.ofSeconds(1);
	static final Duration STATE_PERIOD = Duration.ofMillis(500);
	/** 시작 버튼을 누른 뒤 수거 알림이 너무 늦게 뜨지 않도록 첫 기록은 간격과 상관없이 3초 뒤에 만든다. */
	static final Duration FIRST_COLLECTION_DELAY = Duration.ofSeconds(3);

	private final TaskScheduler scheduler;
	private final Clock clock;
	private final MockProperties properties;
	private final ConnectionStateMonitor monitor;
	private final RobotStateService robotStateService;
	private final CollectionService collectionService;
	private final MockImageUploader imageUploader;

	/** 실행 중인 시뮬레이션. 시작·정지는 this로 동기화하고, 주기 작업은 잠금 없이 읽는다. */
	private volatile Run run;

	/**
	 * 시뮬레이션을 시작한다. 실행 중이면 멈춘 뒤 새 간격으로 다시 시작한다(만든 개수와 자동 정지 시각도 새로 센다).
	 */
	public synchronized MockSimulationResponse start(MockCollectionInterval interval) {
		if (run != null) {
			stop(run);
		}
		var now = clock.instant();
		var started = new Run(interval, now, now.plus(properties.maxDuration()),
			new MockRobotMotion(new SplittableRandom()));
		started.futures.add(scheduler.scheduleAtFixedRate(
			() -> tick(started, "heartbeat", started.heartbeatRunning, this::heartbeat), HEARTBEAT_PERIOD));
		started.futures.add(scheduler.scheduleAtFixedRate(
			() -> tick(started, "state", started.stateRunning, this::state), STATE_PERIOD));
		started.futures.add(scheduler.scheduleAtFixedRate(
			() -> tick(started, "collection", started.collectionRunning, this::collection),
			now.plus(FIRST_COLLECTION_DELAY),
			interval.getPeriod()));
		started.futures.add(scheduler.schedule(() -> stop(started), started.endsAt));
		run = started;

		log.atInfo()
			.addKeyValue("collection_interval", interval.code())
			.log("Mock Simulation Started");
		return toResponse(started);
	}

	/**
	 * 시뮬레이션을 멈춘다. 실행 중이 아니어도 그대로 성공한다(멱등).
	 */
	public synchronized MockSimulationResponse stop() {
		if (run != null) {
			stop(run);
		}
		return status();
	}

	public synchronized MockSimulationResponse status() {
		return run == null ? MockSimulationResponse.stopped() : toResponse(run);
	}

	/**
	 * 서버가 내려갈 때 남은 작업을 정리한다.
	 */
	@PreDestroy
	public void shutdown() {
		stop();
	}

	/**
	 * 주어진 실행만 멈춘다. 자동 종료 작업이 그 사이 새로 시작한 다른 실행을 멈추지 않게 하려는 것이다.
	 */
	private synchronized void stop(Run target) {
		if (run != target) {
			return;
		}
		target.futures.forEach(future -> future.cancel(false));
		run = null;
		log.atInfo()
			.addKeyValue("heartbeat", target.heartbeats.get())
			.addKeyValue("state", target.states.get())
			.addKeyValue("collection", target.collections.get())
			.log("Mock Simulation Stopped");
	}

	private void heartbeat(Run target) {
		monitor.onHeartbeat();
		target.heartbeats.incrementAndGet();
	}

	private void state(Run target) {
		var sample = target.motion.next();
		robotStateService.record(clock.instant(), sample.depthM(), sample.angle(), sample.rc());
		target.states.incrementAndGet();
	}

	/**
	 * 이미지를 먼저 올리고 기록을 저장한다. 수거 알림을 눌러 상세를 열었을 때 이미지가 바로 보이게 하려는 것이다.
	 * 업로드는 오래 걸릴 수 있어서, 그 사이 정지했으면 기록을 저장하지 않는다(정지한 뒤 수거 알림이 뜨지 않게).
	 */
	private void collection(Run target) {
		var eventId = UUID.randomUUID();
		var species = target.motion.nextSpecies();
		imageUploader.upload(eventId, species);
		if (!isActive(target)) {
			return;
		}
		collectionService.record(eventId, clock.instant(), species, target.motion.depth());
		target.collections.incrementAndGet();
	}

	/**
	 * 주기 작업 한 번을 실행한다.
	 * 이미 멈춘 실행이면 아무것도 하지 않고, 같은 종류의 이전 작업이 아직 실행 중이면 이번 주기를 건너뛴다.
	 * 예외는 스케줄러에 맡기지 않고 작업 종류와 함께 남긴 뒤 다음 주기에 다시 시도한다.
	 *
	 * @param running 같은 종류의 작업이 실행 중인지 나타내는 표시
	 */
	private void tick(Run target, String kind, AtomicBoolean running, Consumer<Run> task) {
		if (!isActive(target)) {
			return;
		}
		if (!running.compareAndSet(false, true)) {
			log.atDebug()
				.addKeyValue("kind", kind)
				.log("Mock Simulation Tick Skipped");
			return;
		}
		try {
			task.accept(target);
		} catch (RuntimeException e) {
			log.atWarn()
				.addKeyValue("kind", kind)
				.setCause(e)
				.log("Mock Simulation Tick Failed");
		} finally {
			running.set(false);
		}
	}

	private boolean isActive(Run target) {
		return run == target;
	}

	private static MockSimulationResponse toResponse(Run target) {
		return new MockSimulationResponse(
			true,
			target.interval,
			target.startedAt,
			target.endsAt,
			new MockSimulationResponse.Counts(
				target.heartbeats.get(), target.states.get(), target.collections.get())
		);
	}

	/**
	 * 시뮬레이션 한 번의 실행 상태
	 */
	private static final class Run {

		private final MockCollectionInterval interval;
		private final Instant startedAt;
		private final Instant endsAt;
		private final MockRobotMotion motion;
		private final List<ScheduledFuture<?>> futures = new ArrayList<>();
		private final AtomicLong heartbeats = new AtomicLong();
		private final AtomicLong states = new AtomicLong();
		private final AtomicLong collections = new AtomicLong();
		private final AtomicBoolean heartbeatRunning = new AtomicBoolean();
		private final AtomicBoolean stateRunning = new AtomicBoolean();
		private final AtomicBoolean collectionRunning = new AtomicBoolean();

		private Run(MockCollectionInterval interval, Instant startedAt, Instant endsAt, MockRobotMotion motion) {
			this.interval = interval;
			this.startedAt = startedAt;
			this.endsAt = endsAt;
			this.motion = motion;
		}
	}
}
