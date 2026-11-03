package com.ssafy.allblue.infra.mqtt.handler;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.times;

import java.nio.charset.StandardCharsets;

import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.connection.service.ConnectionEventService;
import com.ssafy.allblue.infra.mqtt.MqttTopics;

@ExtendWith(MockitoExtension.class)
class HeartbeatMessageHandlerTest {

	@Mock
	ConnectionEventService service;

	@InjectMocks
	HeartbeatMessageHandler handler;

	@DisplayName("담당 토픽은 robot/heartbeat이다.")
	@Test
	void topicIsHeartbeat() {
		// when
		var topic = handler.topic();

		// then
		assertThat(topic).isEqualTo(MqttTopics.TOPIC_HEARTBEAT);
	}

	@DisplayName("밀린 heartbeat를 쌓지 않도록 큐 크기는 기본값보다 작다.")
	@Test
	void queueCapacityIsSmallerThanDefault() {
		// when
		var capacity = handler.queueCapacity();

		// then
		assertThat(capacity).isEqualTo(100);
	}

	@DisplayName("메시지를 받으면 서비스에 하트비트 수신을 알린다.")
	@Test
	void notifiesServiceOnHeartbeat() {
		// given
		var message = new MqttMessage("{\"ts\":1}".getBytes(StandardCharsets.UTF_8));

		// when
		handler.handle(message);

		// then
		then(service).should().onHeartbeat();
	}

	@DisplayName("페이로드가 비어 있어도 하트비트로 처리한다.")
	@Test
	void handlesEmptyPayload() {
		// given
		var message = new MqttMessage(new byte[0]);

		// when
		assertThatCode(() -> handler.handle(message)).doesNotThrowAnyException();

		// then
		then(service).should().onHeartbeat();
	}

	@DisplayName("같은 메시지가 중복으로 와도 매번 서비스에 전달한다.")
	@Test
	void forwardsDuplicateMessages() {
		// given
		var message = new MqttMessage("{}".getBytes(StandardCharsets.UTF_8));

		// when
		handler.handle(message);
		handler.handle(message);

		// then
		then(service).should(times(2)).onHeartbeat();
	}
}
