package com.ssafy.allblue.infra.mqtt.handler;

import java.time.Instant;
import java.util.Locale;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.infra.mqtt.MqttTopics;
import com.ssafy.allblue.infra.mqtt.dto.RobotStatePayload;
import com.ssafy.allblue.robot.service.RobotStateService;

import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

@Slf4j
@Component
@RequiredArgsConstructor
public class RobotStateMessageHandler implements MqttMessageHandler {

	private final JsonMapper mapper;
	private final Validator validator;
	private final RobotStateService service;

	@Override
	public String topic() {
		return MqttTopics.TOPIC_STATE;
	}

	@Override
	public void handle(MqttMessage message) {
		RobotStatePayload payload;
		RcCommand rc;
		try {
			payload = mapper.readValue(message.getPayload(), RobotStatePayload.class);
			if (!validator.validate(payload).isEmpty()) {
				throw new IllegalArgumentException();
			}
			rc = RcCommand.valueOf(payload.rc().toUpperCase(Locale.ROOT));
		} catch (JacksonException | IllegalArgumentException e) {
			log.atWarn()
				.addKeyValue("topic", topic())
				.log("Mqtt Payload Invalid");
			return;
		}
		service.record(
			Instant.ofEpochMilli(payload.ts()),
			payload.depthM(),
			payload.q(),
			rc);
	}

}
