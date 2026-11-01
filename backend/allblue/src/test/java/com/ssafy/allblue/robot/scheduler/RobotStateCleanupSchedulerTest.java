package com.ssafy.allblue.robot.scheduler;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.times;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.robot.service.RobotStateService;

@ExtendWith(MockitoExtension.class)
class RobotStateCleanupSchedulerTest {

	@Mock
	RobotStateService service;

	@InjectMocks
	RobotStateCleanupScheduler scheduler;

	@DisplayName("실행될 때마다 서비스에 오래된 상태 삭제를 요청한다.")
	@Test
	void delegatesToServiceOnEachRun() {
		// when
		scheduler.cleanup();
		scheduler.cleanup();

		// then
		then(service).should(times(2)).deleteExpired();
	}

	@DisplayName("서비스에서 예외가 나도 밖으로 던지지 않는다.")
	@Test
	void swallowsRuntimeException() {
		// given
		willThrow(new IllegalStateException("db down"))
			.given(service).deleteExpired();

		// when & then
		assertThatCode(() -> scheduler.cleanup()).doesNotThrowAnyException();
	}

	@DisplayName("한 번 실패해도 다음 주기에 다시 삭제를 시도한다.")
	@Test
	void retriesOnNextRunAfterFailure() {
		// given
		willThrow(new IllegalStateException("db down"))
			.willDoNothing()
			.given(service).deleteExpired();

		// when
		scheduler.cleanup();
		scheduler.cleanup();

		// then
		then(service).should(times(2)).deleteExpired();
	}
}
