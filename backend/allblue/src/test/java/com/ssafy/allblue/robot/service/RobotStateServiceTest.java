package com.ssafy.allblue.robot.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.robot.entity.RobotState;
import com.ssafy.allblue.robot.event.RobotStateSavedEvent;
import com.ssafy.allblue.robot.repository.RobotStateRepository;
import com.ssafy.allblue.support.MutableClock;
import com.ssafy.allblue.support.TestProperties;

@ExtendWith(MockitoExtension.class)
class RobotStateServiceTest {

	static final Instant NOW = Instant.parse("2026-10-19T00:35:00Z");
	// TestProperties.robot()의 보관 기간
	static final Duration RETENTION = Duration.ofDays(1);
	static final Quaternion QUATERNION = new Quaternion(0.9987f, 0.0123f, -0.0241f, 0.0432f);

	@Mock
	RobotStateRepository repository;

	@Mock
	ApplicationEventPublisher publisher;

	RobotStateService service;

	@BeforeEach
	void setup() {
		service = new RobotStateService(new MutableClock(NOW), TestProperties.robot(), repository, publisher);
	}

	@Nested
	@DisplayName("record")
	class Record {

		@DisplayName("쿼터니언 네 값과 수심, 대문자 rc를 저장을 맡긴다.")
		@Test
		void insertsAllValues() {
			// given
			var measuredAt = NOW.minusMillis(500);

			// when
			service.record(measuredAt, 2.35f, QUATERNION, RcCommand.FORWARD);

			// then
			then(repository).should()
				.insertIfAbsent(measuredAt, 0.9987f, 0.0123f, -0.0241f, 0.0432f, 2.35f, "FORWARD");
		}

		@DisplayName("쿼터니언과 수심이 null이면 null로 저장을 맡긴다.")
		@Test
		void insertsNullSensorValues() {
			// when
			service.record(NOW, null, null, RcCommand.NO_SIGNAL);

			// then
			then(repository).should()
				.insertIfAbsent(NOW, null, null, null, null, null, "NO_SIGNAL");
		}

		@DisplayName("보관 기간보다 1ms라도 오래된 상태는 저장하지 않는다.")
		@Test
		void dropsExpiredState() {
			// when
			service.record(NOW.minus(RETENTION).minusMillis(1), 2.35f, QUATERNION, RcCommand.STOP);

			// then
			then(repository).should(never())
				.insertIfAbsent(any(), any(), any(), any(), any(), any(), anyString());
			then(publisher).should(never()).publishEvent(any(Object.class));
		}

		@DisplayName("보관 기간 경계와 같은 시각의 상태는 저장한다.")
		@Test
		void insertsStateAtRetentionBoundary() {
			// given
			var boundary = NOW.minus(RETENTION);

			// when
			service.record(boundary, 2.35f, QUATERNION, RcCommand.STOP);

			// then
			then(repository).should()
				.insertIfAbsent(boundary, 0.9987f, 0.0123f, -0.0241f, 0.0432f, 2.35f, "STOP");
		}

		@DisplayName("이미 같은 측정 시각이 있어 저장되지 않아도 예외를 던지지 않는다.")
		@Test
		void ignoresDuplicate() {
			// given
			given(repository.insertIfAbsent(NOW, 0.9987f, 0.0123f, -0.0241f, 0.0432f, 2.35f, "STOP"))
				.willReturn(0);

			// when & then
			assertThatCode(() -> service.record(NOW, 2.35f, QUATERNION, RcCommand.STOP))
				.doesNotThrowAnyException();
			then(publisher).should(never()).publishEvent(any(Object.class));
		}

		@DisplayName("새로 저장하면 받은 값 그대로 로봇 상태 저장 이벤트를 발행한다.")
		@Test
		void publishesSavedEvent() {
			// given
			given(repository.insertIfAbsent(NOW, 0.9987f, 0.0123f, -0.0241f, 0.0432f, 2.35f, "FORWARD"))
				.willReturn(1);

			// when
			service.record(NOW, 2.35f, QUATERNION, RcCommand.FORWARD);

			// then
			then(publisher).should()
				.publishEvent(new RobotStateSavedEvent(NOW, 2.35f, QUATERNION, RcCommand.FORWARD));
		}

		@DisplayName("쿼터니언과 수심이 null이어도 null 그대로 이벤트를 발행한다.")
		@Test
		void publishesSavedEventWithNullSensorValues() {
			// given
			given(repository.insertIfAbsent(NOW, null, null, null, null, null, "NO_SIGNAL"))
				.willReturn(1);

			// when
			service.record(NOW, null, null, RcCommand.NO_SIGNAL);

			// then
			then(publisher).should()
				.publishEvent(new RobotStateSavedEvent(NOW, null, null, RcCommand.NO_SIGNAL));
		}
	}

	@Nested
	@DisplayName("deleteExpired")
	class DeleteExpired {

		@DisplayName("현재 시각에서 보관 기간을 뺀 시각보다 오래된 상태를 지운다.")
		@Test
		void deletesBeforeRetention() {
			// when
			service.deleteExpired();

			// then
			then(repository).should().deleteByMeasuredAtBefore(NOW.minus(RETENTION));
		}
	}

	@Nested
	@DisplayName("getReplay")
	class GetReplay {

		@DisplayName("현재 시각부터 1시간 전까지를 조회하고 그 구간을 from, to로 응답한다.")
		@Test
		void queriesLastHour() {
			// given
			var from = NOW.minus(Duration.ofHours(1));
			given(repository.findByMeasuredAtBetweenOrderByMeasuredAtAsc(from, NOW)).willReturn(List.of());

			// when
			var response = service.getReplay();

			// then
			assertThat(response.from()).isEqualTo(from);
			assertThat(response.to()).isEqualTo(NOW);
			assertThat(response.samples()).isEmpty();
		}

		@DisplayName("조회한 순서대로 표본을 만들고, IMU 값이 없으면 q를 null로 응답한다.")
		@Test
		void mapsStatesToSamples() {
			// given
			var first = NOW.minusSeconds(1);
			var second = NOW.minusMillis(500);
			given(repository.findByMeasuredAtBetweenOrderByMeasuredAtAsc(NOW.minus(Duration.ofHours(1)), NOW))
				.willReturn(List.of(
					RobotState.of(first, QUATERNION, 2.35f, RcCommand.FORWARD),
					RobotState.of(second, null, null, RcCommand.STOP)
				));

			// when
			var samples = service.getReplay().samples();

			// then
			assertThat(samples).hasSize(2);
			assertThat(samples.get(0).ts()).isEqualTo(first);
			assertThat(samples.get(0).depthM()).isEqualTo(2.35f);
			assertThat(samples.get(0).q()).isEqualTo(QUATERNION);
			assertThat(samples.get(0).rc()).isEqualTo(RcCommand.FORWARD);
			assertThat(samples.get(1).ts()).isEqualTo(second);
			assertThat(samples.get(1).depthM()).isNull();
			assertThat(samples.get(1).q()).isNull();
			assertThat(samples.get(1).rc()).isEqualTo(RcCommand.STOP);
		}
	}

	@Nested
	@DisplayName("getLatest")
	class GetLatest {

		@DisplayName("가장 최근 상태를 측정 시각, 수심, 쿼터니언, rc 그대로 응답한다.")
		@Test
		void mapsLatestState() {
			// given
			given(repository.findTopByOrderByMeasuredAtDesc())
				.willReturn(Optional.of(RobotState.of(NOW, QUATERNION, 2.35f, RcCommand.FORWARD)));

			// when
			var latest = service.getLatest();

			// then
			assertThat(latest.ts()).isEqualTo(NOW);
			assertThat(latest.depthM()).isEqualTo(2.35f);
			assertThat(latest.q()).isEqualTo(QUATERNION);
			assertThat(latest.rc()).isEqualTo(RcCommand.FORWARD);
		}

		@DisplayName("저장된 상태가 없으면 NOT_FOUND 예외를 던진다.")
		@Test
		void throwsNotFoundWhenEmpty() {
			// given
			given(repository.findTopByOrderByMeasuredAtDesc()).willReturn(Optional.empty());

			// when & then
			assertThatThrownBy(() -> service.getLatest())
				.isInstanceOf(BusinessException.class)
				.extracting("errorCode")
				.isEqualTo(ErrorCode.NOT_FOUND);
		}
	}
}
