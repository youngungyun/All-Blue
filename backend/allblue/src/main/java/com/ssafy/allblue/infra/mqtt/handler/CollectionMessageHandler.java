package com.ssafy.allblue.infra.mqtt.handler;

import java.time.Instant;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.springframework.core.retry.RetryException;
import org.springframework.core.retry.RetryTemplate;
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
	private final RetryTemplate retryTemplate;

	@Override
	public String topic() {
		return MqttTopics.TOPIC_COLLECTION;
	}

	@Override
	public void handle(MqttMessage message) {
		parser.parse(topic(), message,
				CollectionPayload.class)
			.ifPresent(this::record);
	}

	/**
	 * 수거 이벤트 저장 중 예외 발생 시 재시도 하는 메서드
	 */
	private void record(CollectionPayload payload) {
		try {
			retryTemplate.execute(() -> {
				service.record(payload.eventId(), Instant.ofEpochMilli(payload.ts()),
					payload.species(), payload.depthM());
				return null;
			});
		} catch (RetryException e) {
			log.atError()
				.addKeyValue("event_id", payload.eventId())
				.setCause(e.getLastException())
				.log("Collection Record Failed");
		}
	}
}
