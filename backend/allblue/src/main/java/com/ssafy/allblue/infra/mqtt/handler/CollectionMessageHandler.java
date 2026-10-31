package com.ssafy.allblue.infra.mqtt.handler;

import java.time.Instant;
import java.util.Locale;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.collection.service.CollectionService;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.infra.mqtt.MqttTopics;
import com.ssafy.allblue.infra.mqtt.dto.CollectionPayload;

import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

@Slf4j
@Component
@RequiredArgsConstructor
public class CollectionMessageHandler implements MqttMessageHandler {

	private final JsonMapper mapper;
	private final Validator validator;
	private final CollectionService service;

	@Override
	public String topic() {
		return MqttTopics.TOPIC_COLLECTION;
	}

	@Override
	public void handle(MqttMessage message) {
		CollectionPayload payload;
		Species species;
		try {
			payload = mapper.readValue(message.getPayload(), CollectionPayload.class);
			if (!validator.validate(payload).isEmpty()) {
				throw new IllegalArgumentException();
			}
			species = Species.valueOf(payload.species().toUpperCase(Locale.ROOT));
		} catch (JacksonException | IllegalArgumentException e) {
			// 토픽 이름만 로그에 출력한다.
			log.atWarn()
				.addKeyValue("topic", topic())
				.log("Mqtt Payload Invalid");
			return;
		}
		service.record(
			payload.eventId(),
			Instant.ofEpochMilli(payload.ts()),
			species,
			payload.depthM()
		);
	}

}
