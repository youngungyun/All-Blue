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

import com.ssafy.allblue.connection.service.ConnectionEventService;

@ExtendWith(MockitoExtension.class)
class ConnectionStateSchedulerTest {

	@Mock
	ConnectionEventService service;

	@InjectMocks
	ConnectionStateScheduler scheduler;

	@DisplayName("실행될 때마다 서비스에 연결 상태 판정을 요청한다.")
	@Test
	void delegatesToServiceOnEachRun() {
		// when
		scheduler.check();
		scheduler.check();

		// then
		then(service).should(times(2)).evaluateState();
	}

	@DisplayName("서비스에서 예외가 나도 밖으로 던지지 않는다.")
	@Test
	void swallowsRuntimeException() {
		// given
		willThrow(new IllegalStateException("db down"))
			.given(service).evaluateState();

		// when & then
		assertThatCode(() -> scheduler.check()).doesNotThrowAnyException();
	}

	@DisplayName("한 번 실패해도 다음 주기에 다시 판정을 시도한다.")
	@Test
	void retriesOnNextRunAfterFailure() {
		// given
		willThrow(new IllegalStateException("db down"))
			.willDoNothing()
			.given(service).evaluateState();

		// when
		scheduler.check();
		scheduler.check();

		// then
		then(service).should(times(2)).evaluateState();
	}
}
