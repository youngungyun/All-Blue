package com.ssafy.allblue.common.time;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.ssafy.allblue.config.JacksonConfig;

import tools.jackson.databind.json.JsonMapper;

class KstInstantSerializerTest {

	private JsonMapper mapper;

	record Sample(Instant at) {
	}

	@BeforeEach
	void setup() {
		var builder = JsonMapper.builder();
		new JacksonConfig().apiDateTimeCustomizer().customize(builder);
		mapper = builder.build();
	}

	@DisplayName("Instant(UTC)를 KST, 밀리초 3자리, +09:00 오프셋 문자열로 직렬화한다.")
	@ParameterizedTest(name = "{0} → {1}")
	@CsvSource({
		// 밀리초가 0이어도 .000을 남긴다.
		"2026-10-27T00:00:00Z,           2026-10-27T09:00:00.000+09:00",
		// UTC 15시 이후는 KST로 다음 날이 된다.
		"2026-10-27T15:30:00Z,           2026-10-28T00:30:00.000+09:00",
		// 밀리 아래 자리는 버린다.
		"2026-10-27T00:00:30.542987654Z, 2026-10-27T09:00:30.542+09:00",
		// 밀리초 한 자리여도 세 자리로 채운다.
		"2026-10-27T00:00:00.5Z,         2026-10-27T09:00:00.500+09:00"
	})
	void serializeInKst(String utc, String expected) {
		// given
		var value = Instant.parse(utc);

		// when
		var json = mapper.writeValueAsString(value);

		// then
		assertThat(json).isEqualTo("\"" + expected + "\"");
	}

	@DisplayName("DTO 안의 Instant 필드에도 같은 형식이 적용된다.")
	@Test
	void serializeField() {
		var sample = new Sample(Instant.parse("2026-10-27T00:00:00Z"));

		var json = mapper.writeValueAsString(sample);

		assertThat(json).isEqualTo("{\"at\":\"2026-10-27T09:00:00.000+09:00\"}");
	}

	@DisplayName("null인 Instant 필드는 null로 직렬화된다.")
	@Test
	void serializeNull() {
		var sample = new Sample(null);

		var json = mapper.writeValueAsString(sample);

		assertThat(json).isEqualTo("{\"at\":null}");
	}
}
