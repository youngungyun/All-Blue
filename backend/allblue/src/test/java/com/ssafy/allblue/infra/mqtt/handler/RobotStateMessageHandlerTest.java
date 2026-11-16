package com.ssafy.allblue.infra.mqtt.handler;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.common.domain.Angle;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.infra.mqtt.MqttPayloadParser;
import com.ssafy.allblue.infra.mqtt.MqttTopics;
import com.ssafy.allblue.robot.service.RobotStateService;

import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(MockitoExtension.class)
class RobotStateMessageHandlerTest {

	static final long TS = 1_760_834_100_000L;
	static final String ANGLE_JSON = "{\"roll\": 1.25, \"pitch\": -2.8, \"yaw\": 92.1}";
	static final Angle ANGLE = new Angle(1.25f, -2.8f, 92.1f);

	static final ValidatorFactory VALIDATOR_FACTORY = Validation.buildDefaultValidatorFactory();

	@Mock
	RobotStateService service;

	RobotStateMessageHandler handler;

	@BeforeEach
	void setup() {
		// 운영 설정(spring.jackson.property-naming-strategy)과 같이 snake_case로 읽는다
		var mapper = JsonMapper.builder()
			.propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
			.build();
		var parser = new MqttPayloadParser(mapper, VALIDATOR_FACTORY.getValidator());
		handler = new RobotStateMessageHandler(parser, service);
	}

	@AfterAll
	static void closeValidatorFactory() {
		VALIDATOR_FACTORY.close();
	}

	static MqttMessage message(String json) {
		return new MqttMessage(json.getBytes(StandardCharsets.UTF_8));
	}

	@DisplayName("담당 토픽은 robot/state다.")
	@Test
	void topicIsState() {
		// when
		var topic = handler.topic();

		// then
		assertThat(topic).isEqualTo(MqttTopics.TOPIC_STATE);
	}

	@DisplayName("소문자 rc를 enum으로 바꾸고 ts를 측정 시각으로 저장을 맡긴다.")
	@Test
	void recordsValidPayload() {
		// given
		var message = message("""
			{"ts": %d, "depth_m": 2.35, "angle": %s, "rc": "forward"}
			""".formatted(TS, ANGLE_JSON));

		// when
		handler.handle(message);

		// then
		then(service).should().record(Instant.ofEpochMilli(TS), 2.35f, ANGLE, RcCommand.FORWARD);
	}

	@DisplayName("밑줄이 들어간 rc도 enum으로 바꾼다.")
	@Test
	void recordsNoSignal() {
		// given
		var message = message("""
			{"ts": %d, "depth_m": 2.35, "angle": %s, "rc": "no_signal"}
			""".formatted(TS, ANGLE_JSON));

		// when
		handler.handle(message);

		// then
		then(service).should().record(Instant.ofEpochMilli(TS), 2.35f, ANGLE, RcCommand.NO_SIGNAL);
	}

	@DisplayName("rc는 대소문자를 가리지 않는다.")
	@ParameterizedTest
	@ValueSource(strings = {"no_signal", "NO_SIGNAL", "No_Signal"})
	void recordsRcIgnoringCase(String rc) {
		// given
		var message = message("""
			{"ts": %d, "depth_m": 2.35, "angle": %s, "rc": "%s"}
			""".formatted(TS, ANGLE_JSON, rc));

		// when
		handler.handle(message);

		// then
		then(service).should().record(Instant.ofEpochMilli(TS), 2.35f, ANGLE, RcCommand.NO_SIGNAL);
	}

	@DisplayName("depth_m이 null이거나 없어도 저장을 맡긴다.")
	@ParameterizedTest
	@ValueSource(strings = {
		"{\"ts\": 1760834100000, \"depth_m\": null, \"angle\": {\"roll\": 1.25, \"pitch\": -2.8, \"yaw\": 92.1}, "
			+ "\"rc\": \"stop\"}",
		"{\"ts\": 1760834100000, \"angle\": {\"roll\": 1.25, \"pitch\": -2.8, \"yaw\": 92.1}, \"rc\": \"stop\"}"
	})
	void recordsNullDepth(String json) {
		// when
		handler.handle(message(json));

		// then
		then(service).should().record(Instant.ofEpochMilli(TS), null, ANGLE, RcCommand.STOP);
	}

	@DisplayName("angle이 null이거나 없어도 저장을 맡긴다.")
	@ParameterizedTest
	@ValueSource(strings = {
		"{\"ts\": 1760834100000, \"depth_m\": 2.35, \"angle\": null, \"rc\": \"stop\"}",
		"{\"ts\": 1760834100000, \"depth_m\": 2.35, \"rc\": \"stop\"}"
	})
	void recordsNullAngle(String json) {
		// when
		handler.handle(message(json));

		// then
		then(service).should().record(Instant.ofEpochMilli(TS), 2.35f, null, RcCommand.STOP);
	}

	@DisplayName("형식이 틀리거나 필수 값이 없거나 angle이 일부만 있거나 모르는 rc면 저장하지 않고 예외도 던지지 않는다.")
	@ParameterizedTest
	@ValueSource(strings = {
		"not-json",
		"",
		"null",
		"{\"ts\": 1760834100000, \"rc\": 0}",
		"{\"ts\": 1760834100000, \"rc\": 1}",
		"{\"depth_m\": 2.35, \"rc\": \"stop\"}",
		"{\"ts\": 1760834100000, \"depth_m\": 2.35}",
		"{\"ts\": \"abc\", \"depth_m\": 2.35, \"rc\": \"stop\"}",
		"{\"ts\": 1760834100000, \"rc\": \"jump\"}",
		"{\"ts\": 1760834100000, \"rc\": \"\"}",
		"{\"ts\": 1760834100000, \"angle\": {}, \"rc\": \"stop\"}",
		"{\"ts\": 1760834100000, \"angle\": {\"roll\": null, \"pitch\": 0.0, \"yaw\": 0.0}, \"rc\": \"stop\"}",
		"{\"ts\": 1760834100000, \"angle\": {\"roll\": 0.0, \"pitch\": 0.0}, \"rc\": \"stop\"}",
		"{\"ts\": 1760834100000, \"angle\": {\"roll\": \"abc\", \"pitch\": 0.0, \"yaw\": 0.0}, \"rc\": \"stop\"}"
	})
	void dropsInvalidPayload(String json) {
		// when & then
		assertThatCode(() -> handler.handle(message(json))).doesNotThrowAnyException();
		then(service).should(never()).record(any(), any(), any(), any());
	}
}
