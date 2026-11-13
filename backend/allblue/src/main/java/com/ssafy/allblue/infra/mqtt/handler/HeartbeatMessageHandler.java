package com.ssafy.allblue.infra.mqtt.handler;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.connection.service.ConnectionStateMonitor;
import com.ssafy.allblue.infra.mqtt.MqttTopics;

import lombok.RequiredArgsConstructor;

/**
 * robot/heartbeat 토픽에 대한 메시지를 처리하는 핸들러
 */
@Component
@RequiredArgsConstructor
public class HeartbeatMessageHandler implements MqttMessageHandler {

	private final ConnectionStateMonitor monitor;

	@Override
	public String topic() {
		return MqttTopics.TOPIC_HEARTBEAT;
	}

	@Override
	public void handle(MqttMessage message) {
		monitor.onHeartbeat();
	}

	@Override
	public int queueCapacity() {
		// 밀린 heartbeat는 의미 없으므로 큐의 크기를 작게 잡음
		return 100;
	}
}
