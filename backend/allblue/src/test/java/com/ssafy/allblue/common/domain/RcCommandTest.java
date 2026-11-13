package com.ssafy.allblue.common.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import tools.jackson.databind.json.JsonMapper;

class RcCommandTest {

	@DisplayName("JSON으로는 명세대로 소문자 이름을 내보낸다.")
	@ParameterizedTest
	@CsvSource({
		"FORWARD, forward",
		"STOP, stop",
		"NO_SIGNAL, no_signal"
	})
	void serializesAsLowerCase(RcCommand rc, String expected) {
		// given
		var mapper = JsonMapper.builder().build();

		// when
		var json = mapper.writeValueAsString(rc);

		// then
		assertThat(json).isEqualTo("\"" + expected + "\"");
	}
}
