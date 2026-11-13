package com.ssafy.allblue.robot.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.config.properties.RobotProperties;
import com.ssafy.allblue.robot.dto.response.RobotStateResponse;
import com.ssafy.allblue.robot.entity.RobotState;
import com.ssafy.allblue.robot.event.RobotStateSavedEvent;
import com.ssafy.allblue.robot.repository.RobotStateRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class RobotStateService {

	private static final Duration REPLAY_WINDOW = Duration.ofHours(1);

	private final Clock clock;
	private final RobotProperties properties;
	private final RobotStateRepository repository;
	private final ApplicationEventPublisher publisher;

	/**
	 * 로봇 상태를 저장한다. 이후 SSE가 연결되어 있으면 이벤트를 발행한다.
	 * 보관 기간이 지난 상태는 버리고, 같은 측정 시간이 이미 있으면 저장하지 않는다.
	 */
	public void record(Instant measuredAt, Float depthM,
		Quaternion quaternion, RcCommand rc) {

		if (measuredAt.isBefore(getExpiredBefore())) {
			log.atDebug()
				.log("Robot State Expired");
			return;
		}

		int inserted;
		if (quaternion == null) {
			inserted = repository.insertIfAbsent(measuredAt, null, null, null, null, depthM, rc.name());
		} else {
			inserted = repository.insertIfAbsent(measuredAt, quaternion.w(), quaternion.x(), quaternion.y(),
				quaternion.z(), depthM, rc.name());
		}
		if (inserted == 0) {
			log.atDebug()
				.log("Robot State Duplicated");
			return;
		}
		// 이벤트 발행
		publisher.publishEvent(new RobotStateSavedEvent(measuredAt, depthM, quaternion, rc));
	}

	/**
	 * 보관 기간이 지난 상태를 지운다.
	 */
	public void deleteExpired() {
		int deleted = repository.deleteByMeasuredAtBefore(getExpiredBefore());
		log.atDebug()
			.addKeyValue("deleted", deleted)
			.log("Expired Robot States Deleted");
	}

	@Transactional(readOnly = true)
	public RobotStateResponse getReplay() {
		var to = Instant.now(clock);
		var from = to.minus(REPLAY_WINDOW);
		var samples = repository.findByMeasuredAtBetweenOrderByMeasuredAtAsc(from, to)
			.stream()
			.map(RobotStateService::toSample)
			.toList();
		return new RobotStateResponse(from, to, samples);
	}

	/**
	 * 가장 최근에 저장된 로봇 상태를 응답한다.
	 *
	 * @throws BusinessException 저장된 상태가 없으면 {@link ErrorCode#NOT_FOUND}
	 */
	@Transactional(readOnly = true)
	public RobotStateResponse.Sample getLatest() {
		return repository.findTopByOrderByMeasuredAtDesc()
			.map(RobotStateService::toSample)
			.orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "저장된 로봇 상태가 없습니다."));
	}

	private Instant getExpiredBefore() {
		return Instant.now(clock).minus(properties.state().retention());
	}

	private static RobotStateResponse.Sample toSample(RobotState state) {
		return new RobotStateResponse.Sample(
			state.getMeasuredAt(),
			state.getDepthM(),
			state.getQuaternion(),
			state.getRc()
		);
	}
}
