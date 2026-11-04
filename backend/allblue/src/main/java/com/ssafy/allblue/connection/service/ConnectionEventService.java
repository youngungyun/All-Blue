package com.ssafy.allblue.connection.service;

import static com.ssafy.allblue.connection.dto.response.ConnectionState.DELAYED;
import static com.ssafy.allblue.connection.dto.response.ConnectionState.DISCONNECTED;
import static com.ssafy.allblue.connection.dto.response.ConnectionState.NORMAL;
import static com.ssafy.allblue.connection.dto.response.ConnectionState.UNKNOWN;
import static com.ssafy.allblue.connection.entity.ConnectionEvent.State;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.connection.dto.response.ConnectionState;
import com.ssafy.allblue.connection.dto.response.ConnectionSummaryResponse;
import com.ssafy.allblue.connection.dto.response.ConnectionTimelineResponse;
import com.ssafy.allblue.connection.dto.response.ConnectionTimelineResponse.Segment;
import com.ssafy.allblue.connection.dto.response.LatestConnectionResponse;
import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.connection.repository.ConnectionEventRepository;

@Service
public class ConnectionEventService {

	private static final Duration WINDOW = Duration.ofHours(6);

	private final ConnectionEventRepository repository;
	private final ConnectionSummaryCalculator calculator;
	private final ConnectionEventSegmentBuilder segmentBuilder;
	private final ConnectionStateMonitor monitor;
	private final Clock clock;

	public ConnectionEventService(ConnectionEventRepository repository,
		ConnectionSummaryCalculator calculator,
		ConnectionEventSegmentBuilder segmentBuilder,
		Clock clock,
		ConnectionStateMonitor monitor) {
		this.repository = repository;
		this.calculator = calculator;
		this.segmentBuilder = segmentBuilder;
		this.clock = clock;
		this.monitor = monitor;
	}

	/**
	 * DB에 연결 이벤트 행이 0건일 때는 UNKNOWN으로 응답한다.
	 */
	@Transactional(readOnly = true)
	public LatestConnectionResponse getCurrentConnectionWithRobot() {
		var latest = repository.findTop1ByOrderByChangedAtDescIdDesc();
		return latest
			.map(this::fromEntity)
			.orElseGet(() -> new LatestConnectionResponse(UNKNOWN, monitor.getSinceLastHeartbeatMs()));
	}

	/**
	 * 최근 6시간 내 연결 상태 요약을 응답한다.
	 */
	@Transactional(readOnly = true)
	public ConnectionSummaryResponse getConnectionSummary() {
		var now = clock.instant();
		var segmentList = getConnectionEventSegmentList(now);

		return toResponse(calculator.calculateSummary(segmentList, now));
	}

	/**
	 * 최근 6시간 내 연결 상태 타임라인 정보를 응답한다.
	 */
	@Transactional(readOnly = true)
	public ConnectionTimelineResponse getConnectionTimeline() {
		var now = clock.instant();
		var segmentList = getConnectionEventSegmentList(now);

		return toResponse(segmentList, now);
	}

	/**
	 * 인자로 받은 시간 기준 윈도우 범위 내의 연결 이벤트와 범위 밖 직전 이벤트를 구하여 반환한다.
	 */
	private List<ConnectionEventSegment> getConnectionEventSegmentList(Instant now) {
		var from = getWindowStart(now);

		var eventList = repository.findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(from);
		var beforeEvent = repository.findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(from);

		return segmentBuilder.build(eventList, beforeEvent, from);
	}

	private Instant getWindowStart(Instant now) {
		return now.minus(WINDOW);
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

	private ConnectionTimelineResponse toResponse(List<ConnectionEventSegment> segmentList, Instant now) {
		var from = getWindowStart(now);

		return ConnectionTimelineResponse.builder()
			.windowStart(from)
			.windowEnd(now)
			.segments(
				segmentList.stream()
					.map(s -> Segment.builder()
						.start(s.start())
						.end(s.end())
						.state(mapEntityStateToDtoState(s.state()))
						.build()).toList()
			)
			.build();
	}

	private LatestConnectionResponse fromEntity(ConnectionEvent connectionEvent) {
		var sinceLastHeartbeatMs = monitor.getSinceLastHeartbeatMs();
		return new LatestConnectionResponse(
			mapEntityStateToDtoState(connectionEvent.getState()), sinceLastHeartbeatMs
		);
	}

	private ConnectionState mapEntityStateToDtoState(ConnectionEvent.State state) {
		return switch (state) {
			case State.NORMAL -> NORMAL;
			case State.DELAYED -> DELAYED;
			case State.DISCONNECTED -> DISCONNECTED;
			case State.UNKNOWN -> UNKNOWN;
		};
	}
}
