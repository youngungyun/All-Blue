package com.ssafy.allblue.infra.mqtt;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

import org.awaitility.Awaitility;
import org.eclipse.paho.mqttv5.client.MqttClient;
import org.eclipse.paho.mqttv5.client.MqttConnectionOptions;
import org.eclipse.paho.mqttv5.client.persist.MemoryPersistence;
import org.eclipse.paho.mqttv5.common.MqttException;
import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import com.ssafy.allblue.config.properties.MqttProperties;
import com.ssafy.allblue.infra.mqtt.handler.MqttMessageHandler;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

class MqttSubscriberTest {

	static final String TOPIC_A = "test/a";
	static final String TOPIC_B = "test/b";

	Logger logger;
	ListAppender<ILoggingEvent> logs;

	MqttSubscriber subscriber;

	@BeforeEach
	void attachAppender() {
		logger = (Logger)LoggerFactory.getLogger(MqttSubscriberTest.class);
		logs = new ListAppender<>();
		logs.start();
		logger.addAppender(logs);
	}

	@AfterEach
	void detachAppend() {
		logger.detachAppender(logs);
	}

	@AfterEach
	void teardown() {
		if (subscriber != null) {
			subscriber.stop();
		}
	}

	@DisplayName("메시지가 오면 그 토픽의 핸들러에게 전달한다.")
	@Test
	void dispatchesMessageToHandlerOfTopic() throws MqttException {
		// given
		var received = new LinkedBlockingQueue<>();
		subscriber = subscriberOf(handler(TOPIC_A, 10, (message) -> received.add(payload(message))));

		// when
		subscriber.messageArrived(TOPIC_A,
			new MqttMessage("hello".getBytes(StandardCharsets.UTF_8)));

		// then
		Awaitility.await().atMost(Duration.ofSeconds(2))
			.untilAsserted(() ->
				assertThat(received).containsExactly("hello"));
	}

	@DisplayName("등록되지 않은 토픽의 메시지가 오면 예외를 던지지 않고 무시한다.")
	@Test
	void ignoresUnknownTopic() throws MqttException {
		// given
		subscriber = subscriberOf(handler(TOPIC_A, 10, (_) -> {
		}));

		// when & then
		assertThatCode(() ->
			subscriber.messageArrived("unknown/topic", new MqttMessage()))
			.doesNotThrowAnyException();
	}

	@DisplayName("핸들러가 예외를 던져도 다음 메시지를 계속 처리한다.")
	@Test
	void keepProcessingAfterHandlerFailure() throws MqttException {
		// given
		var received = new LinkedBlockingQueue<>();
		subscriber = subscriberOf(
			handler(TOPIC_A, 10, (message) -> {
				var body = payload(message);
				if ("boom".equals(body)) {
					throw new IllegalStateException();
				}
				received.add(body);
			})
		);

		// when
		subscriber.messageArrived(TOPIC_A,
			new MqttMessage("boom".getBytes(StandardCharsets.UTF_8)));
		subscriber.messageArrived(TOPIC_A,
			new MqttMessage("ok".getBytes(StandardCharsets.UTF_8)));

		// then
		Awaitility.await().atMost(Duration.ofSeconds(2))
			.untilAsserted(() -> assertThat(received).containsExactly("ok"));
	}

	@DisplayName("한 토픽의 처리가 막혀도 다른 토픽은 계속 처리된다.")
	@Test
	void slowTopicDoesNotBlockOtherTopic() throws MqttException {
		// given
		var release = new CountDownLatch(1);
		var received = new LinkedBlockingQueue<>();
		subscriber = subscriberOf(
			handler(TOPIC_A, 10, _ -> await(release)),
			handler(TOPIC_B, 10, (message) -> received.add(payload(message)))
		);

		// when
		subscriber.messageArrived(TOPIC_A, new MqttMessage("slow".getBytes(StandardCharsets.UTF_8)));
		subscriber.messageArrived(TOPIC_B, new MqttMessage("fast".getBytes(StandardCharsets.UTF_8)));

		// then
		Awaitility.await().atMost(Duration.ofSeconds(3))
			.untilAsserted(() -> assertThat(received).containsExactly("fast"));
		release.countDown();
	}

	@DisplayName("큐가 가득 차면 새 메시지를 버리고 예외를 던지지 않는다.")
	@Test
	void dropsMessageWhenQueueIsFull() throws Exception {
		// given
		var started = new CountDownLatch(1);
		var release = new CountDownLatch(1);
		var processed = new LinkedBlockingQueue<String>();
		subscriber = subscriberOf(handler(TOPIC_A, 1, (message) -> {
			started.countDown();
			await(release);
			processed.add(payload(message));
		}));
		subscriber.messageArrived(TOPIC_A, new MqttMessage("m1".getBytes(StandardCharsets.UTF_8)));
		assertThat(started.await(2, TimeUnit.SECONDS)).isTrue();
		subscriber.messageArrived(TOPIC_A, new MqttMessage("m2".getBytes(StandardCharsets.UTF_8)));

		// when
		// 큐가 가득 차 버려진다.
		assertThatCode(() -> subscriber.messageArrived(TOPIC_A, new MqttMessage("m3".getBytes(StandardCharsets.UTF_8))))
			.doesNotThrowAnyException();
		release.countDown();

		// then
		Awaitility.await().atMost(Duration.ofSeconds(2))
			.untilAsserted(() -> assertThat(processed).containsExactly("m1", "m2"));
	}

	@DisplayName("같은 토픽의 핸들러가 둘이면 기동 시 실패한다.")
	@Test
	void failsFastOnDuplicateTopic() {
		assertThatThrownBy(() -> subscriberOf(
			handler(TOPIC_A, 10, (_) -> {
			}),
			handler(TOPIC_A, 10, (_) -> {
			})
		))
			.isInstanceOf(IllegalStateException.class);
	}

	static MqttSubscriber subscriberOf(MqttMessageHandler... handlers) throws MqttException {
		var client = new MqttClient(
			"tcp://localhost:1883", "test-client", new MemoryPersistence());
		var properties = new MqttProperties("tcp://localhost:1883",
			"test-client", "user", "pass",
			Duration.ofSeconds(30L), Duration.ofDays(1), 1,
			new MqttProperties.Connection(Duration.ofSeconds(3),
				Duration.ofSeconds(6), Duration.ofMillis(500)));

		return new MqttSubscriber(client, new MqttConnectionOptions(), properties, List.of(handlers));
	}

	static MqttMessageHandler handler(String topic, int capacity, Consumer<MqttMessage> action) {
		return new MqttMessageHandler() {
			@Override
			public String topic() {
				return topic;
			}

			@Override
			public void handle(MqttMessage message) {
				action.accept(message);
			}

			@Override
			public int queueCapacity() {
				return capacity;
			}
		};
	}

	static String payload(MqttMessage message) {
		return new String(message.getPayload(), StandardCharsets.UTF_8);
	}

	static void await(CountDownLatch latch) {
		try {
			latch.await(5, TimeUnit.SECONDS);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}
}
