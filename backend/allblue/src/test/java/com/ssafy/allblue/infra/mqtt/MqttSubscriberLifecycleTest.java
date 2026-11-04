package com.ssafy.allblue.infra.mqtt;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

import org.awaitility.Awaitility;
import org.eclipse.paho.mqttv5.client.IMqttToken;
import org.eclipse.paho.mqttv5.client.MqttClient;
import org.eclipse.paho.mqttv5.client.MqttConnectionOptions;
import org.eclipse.paho.mqttv5.common.MqttException;
import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.eclipse.paho.mqttv5.common.MqttSubscription;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import com.ssafy.allblue.config.properties.MqttProperties;
import com.ssafy.allblue.infra.mqtt.handler.MqttMessageHandler;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

/**
 * 브로커 접속·구독·종료 흐름을 가짜 MQTT 클라이언트로 확인한다.
 * 재시도 간격이 5초로 고정되어 있어 재시도를 기다리는 테스트는 각각 5초쯤 걸린다.
 */
class MqttSubscriberLifecycleTest {

	static final String TOPIC = "test/a";
	static final String SERVER_URI = "tcp://localhost:1883";
	static final Duration RETRY_TIMEOUT = Duration.ofSeconds(10);

	MqttClient client;
	MqttSubscriber subscriber;
	Logger logger;
	ListAppender<ILoggingEvent> logs;

	@BeforeEach
	void setup() {
		client = mock(MqttClient.class);
		logger = (Logger)LoggerFactory.getLogger(MqttSubscriber.class);
		logs = new ListAppender<>();
		logs.start();
		logger.addAppender(logs);
	}

	@AfterEach
	void teardown() {
		if (subscriber != null) {
			subscriber.stop();
		}
		logger.detachAppender(logs);
	}

	@DisplayName("접속 중 런타임 예외가 나도 로그를 남기고 다시 접속을 시도한다.")
	@Test
	void retriesConnectAfterRuntimeException() throws MqttException {
		// given
		willThrow(new IllegalStateException("boom"))
			.willDoNothing()
			.given(client).connect(any(MqttConnectionOptions.class));
		subscriber = subscriberOf(handler(message -> {
		}));

		// when
		subscriber.start();

		// then
		Awaitility.await().atMost(RETRY_TIMEOUT).untilAsserted(() ->
			then(client).should(times(2)).connect(any(MqttConnectionOptions.class)));
		assertThat(logs.list).anySatisfy(event -> {
			assertThat(event.getLevel()).isEqualTo(Level.WARN);
			assertThat(event.getMessage()).isEqualTo("Mqtt Connect Failed");
			assertThat(event.getThrowableProxy().getClassName())
				.isEqualTo(IllegalStateException.class.getName());
		});
	}

	@DisplayName("구독에 실패하면 로그를 남기고 다시 구독을 시도한다.")
	@Test
	void retriesSubscribeAfterFailure() throws MqttException {
		// given
		var accepted = tokenOf(0x01);
		given(client.isConnected()).willReturn(true);
		given(client.subscribe(any(MqttSubscription[].class)))
			.willThrow(new MqttException(MqttException.REASON_CODE_CLIENT_EXCEPTION))
			.willReturn(accepted);
		subscriber = subscriberOf(handler(message -> {
		}));
		subscriber.start();

		// when
		subscriber.connectComplete(false, SERVER_URI);

		// then
		Awaitility.await().atMost(RETRY_TIMEOUT).untilAsserted(() ->
			assertThat(messages()).contains("Mqtt Subscribe Failed", "Mqtt Subscribed"));
		then(client).should(times(2)).subscribe(any(MqttSubscription[].class));
	}

	@DisplayName("브로커가 구독을 거부하면(reason code 0x80 이상) 로그를 남기고 다시 구독을 시도한다.")
	@Test
	void retriesSubscribeWhenRejected() throws MqttException {
		// given
		var rejected = tokenOf(0x87);
		var accepted = tokenOf(0x01);
		given(client.isConnected()).willReturn(true);
		given(client.subscribe(any(MqttSubscription[].class)))
			.willReturn(rejected)
			.willReturn(accepted);
		subscriber = subscriberOf(handler(message -> {
		}));
		subscriber.start();

		// when
		subscriber.connectComplete(false, SERVER_URI);

		// then
		Awaitility.await().atMost(RETRY_TIMEOUT).untilAsserted(() ->
			assertThat(messages()).contains("Mqtt Subscribe Rejected", "Mqtt Subscribed"));
		assertThat(logs.list).anySatisfy(event -> {
			assertThat(event.getLevel()).isEqualTo(Level.WARN);
			assertThat(event.getMessage()).isEqualTo("Mqtt Subscribe Rejected");
			assertThat(event.getKeyValuePairs())
				.extracting(kv -> kv.key, kv -> kv.value)
				.containsExactly(tuple("reason_codes", "[135]"));
		});
		then(client).should(times(2)).subscribe(any(MqttSubscription[].class));
	}

	@DisplayName("종료하면 큐에 남은 메시지를 모두 처리한 뒤 반환한다.")
	@Test
	void drainsQueueOnStop() {
		// given
		var processed = new AtomicInteger();
		subscriber = subscriberOf(handler(message -> {
			sleep(100);
			processed.incrementAndGet();
		}));
		for (int i = 0; i < 3; i++) {
			subscriber.messageArrived(TOPIC, new MqttMessage("m".getBytes(StandardCharsets.UTF_8)));
		}

		// when
		subscriber.stop();

		// then
		assertThat(processed).hasValue(3);
	}

	@DisplayName("연결 해제에 실패해도 예외를 던지지 않고 클라이언트를 닫는다.")
	@Test
	void closesClientEvenIfDisconnectFails() throws MqttException {
		// given
		given(client.isConnected()).willReturn(true);
		willThrow(new MqttException(MqttException.REASON_CODE_CLIENT_EXCEPTION))
			.given(client).disconnect();
		subscriber = subscriberOf(handler(message -> {
		}));

		// when & then
		assertThatCode(() -> subscriber.stop()).doesNotThrowAnyException();
		then(client).should().close();
		assertThat(messages()).contains("Mqtt Disconnect Failed");
	}

	@DisplayName("핸들러가 예외를 던지면 토픽과 원인 예외를 담아 ERROR 로그를 남긴다.")
	@Test
	void logsErrorWhenHandlerFails() {
		// given
		subscriber = subscriberOf(handler(message -> {
			throw new IllegalStateException("db down");
		}));

		// when
		subscriber.messageArrived(TOPIC, new MqttMessage());

		// then
		Awaitility.await().atMost(Duration.ofSeconds(2)).untilAsserted(() ->
			assertThat(logs.list).anySatisfy(event -> {
				assertThat(event.getLevel()).isEqualTo(Level.ERROR);
				assertThat(event.getMessage()).isEqualTo("Mqtt Message Handling Failed");
				assertThat(event.getKeyValuePairs())
					.extracting(kv -> kv.key, kv -> kv.value)
					.containsExactly(tuple("topic", TOPIC));
				assertThat(event.getThrowableProxy().getClassName())
					.isEqualTo(IllegalStateException.class.getName());
			}));
	}

	List<String> messages() {
		return logs.list.stream().map(ILoggingEvent::getMessage).toList();
	}

	MqttSubscriber subscriberOf(MqttMessageHandler... handlers) {
		var properties = new MqttProperties(SERVER_URI, "test-client", "user", "pass",
			Duration.ofSeconds(30L), Duration.ofDays(1), 1,
			new MqttProperties.Connection(Duration.ofSeconds(3),
				Duration.ofSeconds(6), Duration.ofMillis(500)));
		return new MqttSubscriber(client, new MqttConnectionOptions(), properties, List.of(handlers));
	}

	static MqttMessageHandler handler(Consumer<MqttMessage> action) {
		return new MqttMessageHandler() {
			@Override
			public String topic() {
				return TOPIC;
			}

			@Override
			public void handle(MqttMessage message) {
				action.accept(message);
			}
		};
	}

	static IMqttToken tokenOf(int... reasonCodes) {
		var token = mock(IMqttToken.class);
		given(token.getReasonCodes()).willReturn(reasonCodes);
		return token;
	}

	static void sleep(long millis) {
		try {
			Thread.sleep(millis);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}
}
