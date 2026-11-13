package com.ssafy.allblue.connection.scheduler;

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

import com.ssafy.allblue.connection.service.ConnectionStateMonitor;

@ExtendWith(MockitoExtension.class)
class ConnectionStateSchedulerTest {

	@Mock
	ConnectionStateMonitor monitor;

	@InjectMocks
	ConnectionStateScheduler scheduler;

	@DisplayName("실행될 때마다 모니터에 연결 상태 판정을 요청한다.")
	@Test
	void delegatesToMonitorOnEachRun() {
		// when
		scheduler.check();
		scheduler.check();

		// then
		then(monitor).should(times(2)).evaluateState();
	}

	@DisplayName("모니터에서 예외가 나도 밖으로 던지지 않는다.")
	@Test
	void swallowsRuntimeException() {
		// given
		willThrow(new IllegalStateException("db down"))
			.given(monitor).evaluateState();

		// when & then
		assertThatCode(() -> scheduler.check()).doesNotThrowAnyException();
	}

	@DisplayName("한 번 실패해도 다음 주기에 다시 판정을 시도한다.")
	@Test
	void retriesOnNextRunAfterFailure() {
		// given
		willThrow(new IllegalStateException("db down"))
			.willDoNothing()
			.given(monitor).evaluateState();

		// when
		scheduler.check();
		scheduler.check();

		// then
		then(monitor).should(times(2)).evaluateState();
	}
}
