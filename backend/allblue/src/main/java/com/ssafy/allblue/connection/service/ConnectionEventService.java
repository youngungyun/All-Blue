package com.ssafy.allblue.connection.service;

import static com.ssafy.allblue.connection.dto.response.ConnectionStatus.DELAYED;
import static com.ssafy.allblue.connection.dto.response.ConnectionStatus.DISCONNECTED;
import static com.ssafy.allblue.connection.dto.response.ConnectionStatus.NORMAL;
import static com.ssafy.allblue.connection.dto.response.ConnectionStatus.UNKNOWN;
import static com.ssafy.allblue.connection.entity.ConnectionEvent.State;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.config.properties.MqttProperties;
import com.ssafy.allblue.connection.dto.response.ConnectionSummaryResponse;
import com.ssafy.allblue.connection.dto.response.LatestConnectionResponse;
import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.connection.repository.ConnectionEventRepository;

@Service
public class ConnectionEventService {

	private static final Duration SUMMARY_WINDOW = Duration.ofHours(24);

	private final ConnectionEventRepository repository;
	private final ConnectionSummaryCalculator calculator;
	private final ConnectionEventSegmentBuilder segmentBuilder;
	private final MqttProperties.Connection threshold;
	private final Clock clock;
	// 서버가 켜질 당시의 시간
	private final Instant startedAt;

	/**
	 * 가장 최근의 하트비트 시간을 저장한다.
	 * 값 갱신은 {@link com.ssafy.allblue.infra.mqtt.handler.HeartbeatMessageHandler}가 한다.
	 */
	private volatile Instant latestHeartbeatAt;

	/**
	 * 가장 최근의 연결 상태를 저장한다.
	 * 스케줄링마다 DB에 상태를 저장하는 것을 방지한다.
	 */
	private State currentState;

	public ConnectionEventService(ConnectionEventRepository repository,
		ConnectionSummaryCalculator calculator,
		ConnectionEventSegmentBuilder segmentBuilder,
		Clock clock, MqttProperties properties) {
		this.repository = repository;
		this.calculator = calculator;
		this.segmentBuilder = segmentBuilder;
		this.clock = clock;
		this.threshold = properties.connection();
		this.startedAt = clock.instant();
	}

	public void onHeartbeat() {
		latestHeartbeatAt = clock.instant();
	}

	/**
	 * DB에 연결 이벤트 행이 0건일 때는 UNKNOWN으로 응답한다.
	 */
	@Transactional(readOnly = true)
	public LatestConnectionResponse getCurrentConnectionWithRobot() {
		var latest = repository.findTop1ByOrderByChangedAtDescIdDesc();
		return latest
			.map(this::fromEntity)
			.orElseGet(() -> new LatestConnectionResponse(UNKNOWN, getSinceLastHeartbeatMs()));
	}

	/**
	 * 스케줄러가 주기적으로 호출한다.
	 * 가장 최근의 연결 상태 시간과 현재 시간을 비교하여,
	 * threshold 이상의 차이가 나며 state가 다르면 연결 상태를 갱신한다.
	 */
	@Transactional
	public void evaluateState() {
		if (currentState == null) {
			currentState = loadCurrentState();
		}
		Decision decision = decide(clock.instant());
		if (decision.state() == currentState) {
			return;
		}
		repository.save(
			ConnectionEvent.of(decision.changedAt(), decision.state()));
		currentState = decision.state();
	}

	/**
	 * 최근 24시간 내 연결 상태 요약을 응답한다.
	 * @return
	 */
	@Transactional(readOnly = true)
	public ConnectionSummaryResponse getConnectionSummary() {
		var now = clock.instant();
		var segmentList = getConnectionEventSegmentList(now);

		return toResponse(calculator.calculateSummary(segmentList, now));
	}

	private List<ConnectionEventSegment> getConnectionEventSegmentList(Instant now) {
		var from = now.minus(SUMMARY_WINDOW);

		var eventList = repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from);
		var beforeEvent = repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from);

		return segmentBuilder.build(eventList, beforeEvent, from);
	}

	private ConnectionSummaryResponse toResponse(ConnectionSummaryCalculator.SummaryResult summary) {
		return ConnectionSummaryResponse.builder()
			.uptimeRatio(summary.uptimeRatio())
			.disconnectCount(summary.disconnectCount())
			.avgDisconnectMs(summary.averageDisconnected())
			.maxDisconnectMs(summary.maxDisconnected())
			.lastDisconnect(summary.lastDisconnectedAt() == null ? null :
				new ConnectionSummaryResponse.LastDisconnect(
					summary.lastDisconnectedAt(),
					summary.isDisconnectingNow()
				))
			.build();
	}

	/**
	 * 가장 최근의 상태를 반환한다.
	 * DB에 행이 없으면 UNKNOWN을 응답한다.
	 */
	private State loadCurrentState() {
		var latest = repository.findTop1ByOrderByChangedAtDescIdDesc();
		return latest
			.map(ConnectionEvent::getState)
			.orElse(State.UNKNOWN);
	}

	/**
	 * 현재 시간과 하트비트 시간으로 연결 상태를 파악한 후,
	 * 현재 연결 상태와 바뀐 시간을 응답한다.
	 * threshold와 시간 차이가 같을 때는 연결 상태를 변경하지 않는다.
	 */
	private Decision decide(Instant now) {
		var heartbeat = latestHeartbeatAt;
		Duration delayed = threshold.delayedThreshold();
		Duration disconnected = threshold.disconnectedThreshold();

		// 첫 서버 기동 시, disconnected threshold가 지나야 disconnected 처리한다.
		// 지나지 않았을 경우 현재 상태를 유지한다.
		if (heartbeat == null) {
			var limit = startedAt.plus(disconnected);
			return now.isAfter(limit)
				? new Decision(limit, State.DISCONNECTED)
				: new Decision(now, currentState);
		}

		Duration elapsed = Duration.between(heartbeat, now);
		if (elapsed.compareTo(disconnected) > 0) {
			return new Decision(heartbeat.plus(disconnected), State.DISCONNECTED);
		}
		if (elapsed.compareTo(delayed) > 0) {
			return new Decision(heartbeat.plus(delayed), State.DELAYED);
		}
		return new Decision(heartbeat, State.NORMAL);
	}

	private LatestConnectionResponse fromEntity(ConnectionEvent connectionEvent) {
		var sinceLastHeartbeatMs = getSinceLastHeartbeatMs();
		return switch (connectionEvent.getState()) {
			case State.NORMAL -> new LatestConnectionResponse(NORMAL, sinceLastHeartbeatMs);
			case State.DELAYED -> new LatestConnectionResponse(DELAYED, sinceLastHeartbeatMs);
			case State.DISCONNECTED -> new LatestConnectionResponse(DISCONNECTED, sinceLastHeartbeatMs);
			case State.UNKNOWN -> new LatestConnectionResponse(UNKNOWN, sinceLastHeartbeatMs);
		};
	}

	/**
	 * 마지막 heartbeat 이후 지난 시간(ms)을 반환한다. 받은 적이 없으면 null.
	 */
	private Long getSinceLastHeartbeatMs() {
		var heartbeat = latestHeartbeatAt;
		if (heartbeat == null) {
			return null;
		}
		return Math.max(Duration.between(heartbeat, clock.instant()).toMillis(), 0L);
	}

	private record Decision(Instant changedAt, State state) {
	}
}
