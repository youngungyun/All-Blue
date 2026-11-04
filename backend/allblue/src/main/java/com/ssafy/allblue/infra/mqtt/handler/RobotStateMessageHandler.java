package com.ssafy.allblue.infra.mqtt.handler;

import java.time.Instant;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.infra.mqtt.MqttPayloadParser;
import com.ssafy.allblue.infra.mqtt.MqttTopics;
import com.ssafy.allblue.infra.mqtt.dto.RobotStatePayload;
import com.ssafy.allblue.robot.service.RobotStateService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Component
@RequiredArgsConstructor
public class RobotStateMessageHandler implements MqttMessageHandler {

	private final MqttPayloadParser parser;
	private final RobotStateService service;

	@Override
	public String topic() {
		return MqttTopics.TOPIC_STATE;
	}

	@Override
	public void handle(MqttMessage message) {
		parser.parse(topic(), message, RobotStatePayload.class)
			.ifPresent(payload ->
				service.record(
					Instant.ofEpochMilli(payload.ts()),
					payload.depthM(),
					payload.q(),
					payload.rc()
				)
			);
	}
}
