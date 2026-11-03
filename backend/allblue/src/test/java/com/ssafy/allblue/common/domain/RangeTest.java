package com.ssafy.allblue.common.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import tools.jackson.databind.json.JsonMapper;

class RangeTest {

	@DisplayName("요청 값으로 범위를 찾는다.")
	@ParameterizedTest(name = "{0} -> {1}")
	@CsvSource({
		"7d, DAY_7, 7",
		"30d, DAY_30, 30"
	})
	void findsByCode(String code, Range expected, int days) {
		// when
		var range = Range.fromCode(code);

		// then
		assertThat(range).isEqualTo(expected);
		assertThat(range.getValue()).isEqualTo(days);
	}

	@DisplayName("모르는 값이거나 대소문자·형식이 다르면 IllegalArgumentException을 던진다.")
	@ParameterizedTest
	@ValueSource(strings = {"1d", "7D", "7", "DAY_7", " 7d", ""})
	void rejectsUnknownCode(String code) {
		assertThatThrownBy(() -> Range.fromCode(code))
			.isInstanceOf(IllegalArgumentException.class);
	}

	@DisplayName("JSON으로는 요청 값 그대로 나간다.")
	@ParameterizedTest(name = "{0} -> {1}")
	@CsvSource({
		"DAY_7, \"7d\"",
		"DAY_30, \"30d\""
	})
	void serializesAsCode(Range range, String expectedJson) {
		// when
		var json = JsonMapper.builder().build().writeValueAsString(range);

		// then
		assertThat(json).isEqualTo(expectedJson);
	}
}
