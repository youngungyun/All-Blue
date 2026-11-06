package com.ssafy.allblue.common.error;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatusCode;

class ErrorCodeTest {

	@DisplayName("""
		HTTP Status에 맞는 ErrorCode를 고르고, 없으면
		4XX는 INVALID_REQUEST, 5XX는 INTERNAL_SERVER_ERROR로 정한다.
		""")
	@ParameterizedTest(name = "{0} → {1}")
	@CsvSource({
		"400, INVALID_REQUEST",
		"404, NOT_FOUND",
		"405, METHOD_NOT_ALLOWED",
		"500, INTERNAL_SERVER_ERROR",
		"502, STORAGE_UNAVAILABLE",
		"409, INVALID_REQUEST", // 일치하는 코드가 없는 4XX
		"503, INTERNAL_SERVER_ERROR" // 일치하는 코드가 없는 5XX
	})
	void fromStatus(int status, ErrorCode expected) {
		// given, when
		var result = ErrorCode.fromStatus(HttpStatusCode.valueOf(status));

		// then
		assertThat(result).isEqualTo(expected);
	}
}
