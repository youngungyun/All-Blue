package com.ssafy.allblue.infra.mqtt;

import static org.assertj.core.api.Assertions.assertThat;
import static org.testcontainers.shaded.org.awaitility.Awaitility.await;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.eclipse.paho.mqttv5.client.MqttClient;
import org.eclipse.paho.mqttv5.client.MqttConnectionOptions;
import org.eclipse.paho.mqttv5.client.persist.MemoryPersistence;
import org.eclipse.paho.mqttv5.common.MqttException;
import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;

import com.ssafy.allblue.infra.mqtt.handler.MqttMessageHandler;
import com.ssafy.allblue.support.IntegrationTestSupport;
import com.ssafy.allblue.support.container.MosquittoContainerConfig;

@Import({MosquittoContainerConfig.class,
	MqttSubscriberIntegrationTest.RecordingConfig.class})
class MqttSubscriberIntegrationTest extends IntegrationTestSupport {

	static final String TOPIC = "test/echo";

	@Autowired
	BlockingQueue<String> received;

	@Value("${app.mqtt.broker-url}")
	String brokerUrl;

	@DisplayName("브로커에 발행한 메시지가 핸들러까지 전달된다.")
	@Test
	void deliverPublishedMessageToHandler() throws MqttException {
		// given
		var publisher = new MqttClient(brokerUrl, "test-publisher", new MemoryPersistence());
		publisher.connect(new MqttConnectionOptions());

		try {
			// when & then
			await().atMost(Duration.ofSeconds(10))
				.untilAsserted(() -> {
					publisher.publish(TOPIC, new MqttMessage("hello".getBytes(StandardCharsets.UTF_8)));
					assertThat(received.poll(200, TimeUnit.MICROSECONDS))
						.isEqualTo("hello");
				});
		} finally {
			publisher.disconnect();
			publisher.close();
		}
	}

	@TestConfiguration(proxyBeanMethods = false)
	static class RecordingConfig {

		@Bean
		BlockingQueue<String> received() {
			return new LinkedBlockingQueue<>();
		}

		@Bean
		MqttMessageHandler echoHandler(BlockingQueue<String> received) {
			return new MqttMessageHandler() {
				@Override
				public String topic() {
					return TOPIC;
				}

				@Override
				public void handle(MqttMessage message) {
					received.add(new String(message.getPayload(), StandardCharsets.UTF_8));
				}
			};
		}
	}
}
