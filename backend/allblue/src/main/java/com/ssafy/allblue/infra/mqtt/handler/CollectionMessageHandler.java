package com.ssafy.allblue.infra.mqtt.handler;

import java.time.Instant;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.collection.service.CollectionService;
import com.ssafy.allblue.infra.mqtt.MqttPayloadParser;
import com.ssafy.allblue.infra.mqtt.MqttTopics;
import com.ssafy.allblue.infra.mqtt.dto.CollectionPayload;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Component
@RequiredArgsConstructor
public class CollectionMessageHandler implements MqttMessageHandler {

	private final MqttPayloadParser parser;
	private final CollectionService service;

	@Override
	public String topic() {
		return MqttTopics.TOPIC_COLLECTION;
	}

	@Override
	public void handle(MqttMessage message) {
		parser.parse(topic(), message, CollectionPayload.class)
			.ifPresent(payload ->
				service.record(
					payload.eventId(),
					Instant.ofEpochMilli(payload.ts()),
					payload.species(),
					payload.depthM()
				)
			);
	}
}
