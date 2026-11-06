package com.ssafy.allblue.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.core.retry.RetryPolicy;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.transaction.CannotCreateTransactionException;

class MqttConfigTest {

	RetryPolicy policy;

	@BeforeEach
	void setup() {
		policy = new MqttConfig().collectionRetryTemplate().getRetryPolicy();
	}

	static Stream<Throwable> transientFailures() {
		return Stream.of(
			new CannotCreateTransactionException("db down"),
			new DataAccessResourceFailureException("connection refused"),
			new QueryTimeoutException("timeout")
		);
	}

	static Stream<Throwable> permanentFailures() {
		return Stream.of(
			new DataIntegrityViolationException("check violated"),
			new IllegalStateException("boom"),
			new NullPointerException()
		);
	}

	@DisplayName("수거 기록 저장은 DB 연결·트랜잭션·일시적 오류를 재시도한다.")
	@ParameterizedTest(name = "{0}")
	@MethodSource("transientFailures")
	void retriesTransientFailures(Throwable failure) {
		// when
		var retry = policy.shouldRetry(failure);

		// then
		assertThat(retry).isTrue();
	}

	@DisplayName("재시도해도 소용없는 오류는 재시도하지 않는다.")
	@ParameterizedTest(name = "{0}")
	@MethodSource("permanentFailures")
	void doesNotRetryPermanentFailures(Throwable failure) {
		// when
		var retry = policy.shouldRetry(failure);

		// then
		assertThat(retry).isFalse();
	}
}
