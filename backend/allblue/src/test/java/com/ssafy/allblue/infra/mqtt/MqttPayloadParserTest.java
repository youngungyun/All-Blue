package com.ssafy.allblue.infra.mqtt;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import jakarta.validation.constraints.NotNull;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

class MqttPayloadParserTest {

	static final String TOPIC = "robot/test";

	static final ValidatorFactory VALIDATOR_FACTORY = Validation.buildDefaultValidatorFactory();

	record SamplePayload(@NotNull String name) {
	}

	enum SampleType {
		FIRST,
		SECOND
	}

	record EnumPayload(@NotNull SampleType type) {
	}

	record SnakeCasePayload(@NotNull String robotName) {
	}

	MqttPayloadParser parser;

	@BeforeEach
	void setup() {
		parser = new MqttPayloadParser(JsonMapper.builder().build(), VALIDATOR_FACTORY.getValidator());
	}

	@AfterAll
	static void closeValidatorFactory() {
		VALIDATOR_FACTORY.close();
	}

	static MqttMessage message(String json) {
		return new MqttMessage(json.getBytes(StandardCharsets.UTF_8));
	}

	@DisplayName("형식과 검증을 통과하면 요청한 타입으로 변환해 돌려준다.")
	@Test
	void returnsParsedPayload() {
		// when
		var payload = parser.parse(TOPIC, message("{\"name\": \"robot\"}"), SamplePayload.class);

		// then
		assertThat(payload).contains(new SamplePayload("robot"));
	}

	@DisplayName("JSON 형식이 틀리거나 본문이 null이거나 검증에 실패하면 예외 없이 빈 값을 돌려준다.")
	@ParameterizedTest
	@ValueSource(strings = {
		"not-json",
		"",
		"null",
		"{}",
		"{\"name\": null}"
	})
	void returnsEmptyWhenInvalid(String json) {
		// when
		var payload = parser.parse(TOPIC, message(json), SamplePayload.class);

		// then
		assertThat(payload).isEmpty();
	}

	@DisplayName("enum 값은 이름으로 변환한다.")
	@Test
	void parsesEnumByName() {
		// when
		var payload = parser.parse(TOPIC, message("{\"type\": \"SECOND\"}"), EnumPayload.class);

		// then
		assertThat(payload).contains(new EnumPayload(SampleType.SECOND));
	}

	@DisplayName("숫자를 enum 순서로 해석하지 않고 빈 값을 돌려준다.")
	@ParameterizedTest
	@ValueSource(ints = {0, 1})
	void rejectsNumberForEnum(int number) {
		// when
		var payload = parser.parse(TOPIC, message("{\"type\": " + number + "}"), EnumPayload.class);

		// then
		assertThat(payload).isEmpty();
	}

	@DisplayName("주입받은 매퍼의 설정은 그대로 유지한다.")
	@Test
	void keepsInjectedMapperSettings() {
		// given
		var mapper = JsonMapper.builder()
			.propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
			.build();
		var snakeCaseParser = new MqttPayloadParser(mapper, VALIDATOR_FACTORY.getValidator());

		// when
		var payload = snakeCaseParser.parse(TOPIC, message("{\"robot_name\": \"robot\"}"), SnakeCasePayload.class);

		// then
		assertThat(payload).contains(new SnakeCasePayload("robot"));
	}
}
