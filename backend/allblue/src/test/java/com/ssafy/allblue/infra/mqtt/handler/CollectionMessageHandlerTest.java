package com.ssafy.allblue.infra.mqtt.handler;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;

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

import com.ssafy.allblue.collection.service.CollectionService;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.infra.mqtt.MqttPayloadParser;
import com.ssafy.allblue.infra.mqtt.MqttTopics;

import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(MockitoExtension.class)
class CollectionMessageHandlerTest {

	static final UUID EVENT_ID = UUID.fromString("b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d");
	static final long TS = 1_760_833_920_000L;

	static final ValidatorFactory VALIDATOR_FACTORY = Validation.buildDefaultValidatorFactory();

	@Mock
	CollectionService service;

	CollectionMessageHandler handler;

	@BeforeEach
	void setup() {
		// 운영 설정(spring.jackson.property-naming-strategy)과 같이 snake_case로 읽는다
		var mapper = JsonMapper.builder()
			.propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
			.build();
		var parser = new MqttPayloadParser(mapper, VALIDATOR_FACTORY.getValidator());
		handler = new CollectionMessageHandler(parser, service);
	}

	@AfterAll
	static void closeValidatorFactory() {
		VALIDATOR_FACTORY.close();
	}

	static MqttMessage message(String json) {
		return new MqttMessage(json.getBytes(StandardCharsets.UTF_8));
	}

	@DisplayName("담당 토픽은 robot/collection이다.")
	@Test
	void topicIsCollection() {
		// when
		var topic = handler.topic();

		// then
		assertThat(topic).isEqualTo(MqttTopics.TOPIC_COLLECTION);
	}

	@DisplayName("소문자 species를 enum으로 바꾸고 ts를 수거 시각으로 저장을 맡긴다.")
	@Test
	void recordsValidPayload() {
		// given
		var message = message("""
			{"event_id": "%s", "ts": %d, "species": "sea_urchin", "depth_m": 2.35}
			""".formatted(EVENT_ID, TS));

		// when
		handler.handle(message);

		// then
		then(service).should().record(EVENT_ID, Instant.ofEpochMilli(TS), Species.SEA_URCHIN, 2.35f);
	}

	@DisplayName("species는 대소문자를 가리지 않는다.")
	@ParameterizedTest
	@ValueSource(strings = {"starfish", "STARFISH", "Starfish"})
	void recordsSpeciesIgnoringCase(String species) {
		// given
		var message = message("""
			{"event_id": "%s", "ts": %d, "species": "%s"}
			""".formatted(EVENT_ID, TS, species));

		// when
		handler.handle(message);

		// then
		then(service).should().record(EVENT_ID, Instant.ofEpochMilli(TS), Species.STARFISH, null);
	}

	@DisplayName("depth_m이 null이거나 없어도 저장을 맡긴다.")
	@ParameterizedTest
	@ValueSource(strings = {
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"ts\": 1760833920000, \"species\": \"starfish\", "
			+ "\"depth_m\": null}",
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"ts\": 1760833920000, \"species\": \"starfish\"}"
	})
	void recordsNullDepth(String json) {
		// when
		handler.handle(message(json));

		// then
		then(service).should().record(EVENT_ID, Instant.ofEpochMilli(TS), Species.STARFISH, null);
	}

	@DisplayName("형식이 틀리거나 필수 값이 없거나 모르는 종이면 저장하지 않고 예외도 던지지 않는다.")
	@ParameterizedTest
	@ValueSource(strings = {
		"not-json",
		"",
		"null",
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"ts\": 1760833920000, \"species\": 0}",
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"ts\": 1760833920000, \"species\": 1}",
		"{\"ts\": 1760833920000, \"species\": \"starfish\"}",
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"species\": \"starfish\"}",
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"ts\": 1760833920000}",
		"{\"event_id\": \"not-a-uuid\", \"ts\": 1760833920000, \"species\": \"starfish\"}",
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"ts\": \"abc\", \"species\": \"starfish\"}",
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"ts\": 1760833920000, \"species\": \"startfish\"}",
		"{\"event_id\": \"b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d\", \"ts\": 1760833920000, \"species\": \"\"}"
	})
	void dropsInvalidPayload(String json) {
		// when & then
		assertThatCode(() -> handler.handle(message(json))).doesNotThrowAnyException();
		then(service).should(never()).record(any(), any(), any(), any());
	}
}
