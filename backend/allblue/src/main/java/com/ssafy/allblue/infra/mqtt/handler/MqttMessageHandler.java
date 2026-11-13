package com.ssafy.allblue.infra.mqtt.handler;

import org.eclipse.paho.mqttv5.common.MqttMessage;

/**
 * 토픽별 메시지 도착 시 해야할 작업을 정의하는 인터페이스
 */
public interface MqttMessageHandler {

	String topic();

	void handle(MqttMessage message);

	/**
	 * 해당 토픽을 담당하는 스레드가 사용할 큐의 크기
	 */
	default int queueCapacity() {
		return 1_000;
	}
}
