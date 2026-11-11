package com.ssafy.allblue.connection.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.common.domain.ConnectionState;
import com.ssafy.allblue.config.properties.MqttProperties;
import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.connection.event.ConnectionStateChangedEvent;
import com.ssafy.allblue.connection.event.HeartbeatReceivedEvent;
import com.ssafy.allblue.connection.repository.ConnectionEventRepository;

@Component
public class ConnectionStateMonitor {

	private final ApplicationEventPublisher publisher;
	private final ConnectionEventRepository repository;

	private final Clock clock;
	// 서버가 켜질 당시의 시간
	private final Instant startedAt;
	private final MqttProperties.Connection threshold;
	/**
	 * 가장 최근의 하트비트 시간을 저장한다.
	 * 값 갱신은 {@link com.ssafy.allblue.infra.mqtt.handler.HeartbeatMessageHandler}가 한다.
	 */
	private volatile Instant latestHeartbeatAt;
	/**
	 * 가장 최근의 연결 상태를 저장한다.
	 * 스케줄링마다 DB에 상태를 저장하는 것을 방지한다.
	 */
	private ConnectionState currentState;

	public ConnectionStateMonitor(
		ApplicationEventPublisher publisher,
		ConnectionEventRepository repository,
		Clock clock,
		MqttProperties properties
	) {
		this.publisher = publisher;
		this.repository = repository;
		this.clock = clock;
		this.startedAt = clock.instant();
		this.threshold = properties.connection();
	}

	/**
	 * heartbeat를 받은 시각을 기록하고 {@link HeartbeatReceivedEvent}를 발행한다.
	 * 연결 상태 판정은 여기서 하지 않고 스케줄러가 {@link #evaluateState()}로 한다.
	 */
	public void onHeartbeat() {
		var now = clock.instant();
		latestHeartbeatAt = now;
		publisher.publishEvent(new HeartbeatReceivedEvent(now));
	}

	/**
	 * 스케줄러가 주기적으로 호출한다.
	 * 가장 최근의 연결 상태 시간과 현재 시간을 비교하여,
	 * threshold 이상의 차이가 나며 state가 다르면 연결 상태를 갱신한다.
	 * 상태가 바뀌지 않는 대부분의 주기에는 DB 트랜잭션을 열지 않도록 메서드에 @Transactional을 붙이지 않는다.
	 * 저장(save)은 리포지토리의 트랜잭션으로 처리된다.
	 */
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
		// 이벤트 발행
		publisher.publishEvent(new ConnectionStateChangedEvent(decision.state(), decision.changedAt()));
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
				? new Decision(limit, ConnectionState.DISCONNECTED)
				: new Decision(now, currentState);
		}

		Duration elapsed = Duration.between(heartbeat, now);
		if (elapsed.compareTo(disconnected) > 0) {
			return new Decision(heartbeat.plus(disconnected), ConnectionState.DISCONNECTED);
		}
		if (elapsed.compareTo(delayed) > 0) {
			return new Decision(heartbeat.plus(delayed), ConnectionState.DELAYED);
		}
		return new Decision(heartbeat, ConnectionState.NORMAL);
	}

	/**
	 * 가장 최근의 상태를 반환한다.
	 * DB에 행이 없으면 UNKNOWN을 응답한다.
	 */
	private ConnectionState loadCurrentState() {
		var latest = repository.findTop1ByOrderByChangedAtDescIdDesc();
		return latest
			.map(ConnectionEvent::getState)
			.orElse(ConnectionState.UNKNOWN);
	}

	/**
	 * 마지막 heartbeat 이후 지난 시간(ms)을 반환한다. 받은 적이 없으면 null.
	 */
	public Long getSinceLastHeartbeatMs() {
		var heartbeat = latestHeartbeatAt;
		if (heartbeat == null) {
			return null;
		}
		return Math.max(Duration.between(heartbeat, clock.instant()).toMillis(), 0L);
	}

	private record Decision(Instant changedAt, ConnectionState state) {
	}
}
