package com.ssafy.allblue.infra.mqtt;

import java.nio.charset.StandardCharsets;
import java.util.Optional;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.springframework.stereotype.Component;

import jakarta.validation.Validator;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.cfg.EnumFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * MQTT 페이로드를 DTO로 변환하고 검증한다.
 */
@Slf4j
@Component
public class MqttPayloadParser {

	private static final int MAX_PAYLOAD_LOG_LENGTH = 1000;

	private final JsonMapper mapper;
	private final Validator validator;

	public MqttPayloadParser(JsonMapper mapper, Validator validator) {
		this.mapper = mapper.rebuild()
			.enable(EnumFeature.FAIL_ON_NUMBERS_FOR_ENUMS)
			.build();
		this.validator = validator;
	}

	/**
	 * 변환이나 검증에 실패하면 WARN 로그를 남기고 빈 값을 돌려준다.
	 */
	public <T> Optional<T> parse(String topic, MqttMessage message,
		Class<T> type) {
		try {
			var payload = mapper.readValue(message.getPayload(), type);
			if (!validator.validate(payload).isEmpty()) {
				throw new IllegalArgumentException();
			}
			return Optional.of(payload);
		} catch (JacksonException | IllegalArgumentException e) {
			log.atWarn()
				.addKeyValue("topic", topic)
				.addKeyValue("payload", preview(message.getPayload()))
				.log("Mqtt Payload Invalid");
			return Optional.empty();
		}
	}

	/**
	 * 로그가 너무 길어지지 않도록 페이로드를 앞부분만 잘라 문자열로 만든다.
	 */
	private static String preview(byte[] payload) {
		var text = new String(payload, StandardCharsets.UTF_8);
		if (text.length() <= MAX_PAYLOAD_LOG_LENGTH) {
			return text;
		}
		return text.substring(0, MAX_PAYLOAD_LOG_LENGTH) + "...(truncated)";
	}
}
