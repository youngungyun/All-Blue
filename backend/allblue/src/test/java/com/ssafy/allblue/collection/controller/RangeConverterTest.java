package com.ssafy.allblue.collection.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.ssafy.allblue.common.domain.Range;

class RangeConverterTest {

	RangeConverter converter = new RangeConverter();

	@DisplayName("쿼리 파라미터 값을 범위로 바꾼다.")
	@Test
	void convertsCode() {
		// when & then
		assertThat(converter.convert("7d")).isEqualTo(Range.DAY_7);
		assertThat(converter.convert("30d")).isEqualTo(Range.DAY_30);
	}

	@DisplayName("모르는 값이면 IllegalArgumentException을 던져 400으로 응답되게 한다.")
	@Test
	void rejectsUnknownCode() {
		assertThatThrownBy(() -> converter.convert("1y"))
			.isInstanceOf(IllegalArgumentException.class);
	}
}
