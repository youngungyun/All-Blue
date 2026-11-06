package com.ssafy.allblue.infra.mqtt;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.eclipse.paho.mqttv5.client.IMqttToken;
import org.eclipse.paho.mqttv5.client.MqttCallback;
import org.eclipse.paho.mqttv5.client.MqttClient;
import org.eclipse.paho.mqttv5.client.MqttConnectionOptions;
import org.eclipse.paho.mqttv5.client.MqttDisconnectResponse;
import org.eclipse.paho.mqttv5.common.MqttException;
import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.eclipse.paho.mqttv5.common.MqttSubscription;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.config.properties.MqttProperties;
import com.ssafy.allblue.infra.mqtt.handler.MqttMessageHandler;

import lombok.extern.slf4j.Slf4j;

/**
 * MQTT 연결 및 재접속 시도, 구독, 핸들러에게 메시지 처리 위임을 담당한다.
 */
@Slf4j
@Component
public class MqttSubscriber implements MqttCallback, SmartLifecycle {

	// MQTT 접속 재시도 시간
	private static final long CONNECT_RETRY_SECONDS = 5;

	// 서버 종료 시 핸들링 스레드를 기다리는 시간
	private static final long STOP_WAIT_SECONDS = 10L;

	// MQTT 5.0: 0x80 이상의 reason code는 실패를 뜻한다.
	private static final int SUBACK_FAILURE = 0x80;

	private final MqttClient client;
	private final MqttConnectionOptions options;
	private final MqttProperties properties;
	private final Map<String, MqttMessageHandler> handlers;
	private final Map<String, ExecutorService> executors;
	// 메시지 브로커와의 연결 및 재시도, 구독을 담당하는 별도의 스레드
	private final ScheduledExecutorService connectExecutor =
		Executors.newSingleThreadScheduledExecutor();
	private volatile boolean running;

	@Autowired
	public MqttSubscriber(MqttClient client, MqttConnectionOptions options,
		MqttProperties properties, List<MqttMessageHandler> handlerList) {
		this.client = client;
		this.options = options;
		this.properties = properties;

		// 중복된 토픽의 핸들러면 `IllegalStateException` 발생
		this.handlers = handlerList.stream()
			.collect(Collectors.toMap(MqttMessageHandler::topic,
				Function.identity()));
		// 토픽마다 스레드를 만들어 메시지를 처리한다.
		this.executors = handlers.values().stream()
			.collect(Collectors.toMap(MqttMessageHandler::topic,
				handler -> newExecutor(handler.topic(),
					handler.queueCapacity())));
	}

	/**
	 * 해당 토픽을 담당할 스레드를 생성한다.
	 * 큐에는 크기 제한을 둔다.
	 */
	private static ExecutorService newExecutor(String topic, int capacity) {
		return new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MICROSECONDS,
			new ArrayBlockingQueue<>(capacity),
			(runnable) -> new Thread(runnable, "mqtt-" + topic.replace('/', '-')));
	}

	@Override
	public void start() {
		running = true;
		client.setCallback(this);
		connectExecutor.execute(this::connect);
	}

	/**
	 * 메시지 브로커와의 연결 및 재접속 시도
	 *
	 * 연결 실패 시 재시도하므로 WARN 로그를 남긴다.
	 */
	private void connect() {
		if (!running) {
			return;
		}
		try {
			client.connect(options);
		} catch (MqttException | RuntimeException e) {
			log.atWarn()
				.setCause(e)
				.log("Mqtt Connect Failed");
			connectExecutor.schedule(this::connect, CONNECT_RETRY_SECONDS, TimeUnit.SECONDS);
		}
	}

	/**
	 * 토픽을 구독한다.
	 * 실패 시 재시도한다.
	 */
	private void subscribe() {
		if (!running) {
			return;
		}
		try {
			var token = client.subscribe(subscriptions());
			var codes = token.getReasonCodes();
			if (codes == null || Arrays.stream(codes).allMatch(code -> code < SUBACK_FAILURE)) {
				log.atInfo()
					.addKeyValue("topics", handlers.keySet())
					.log("Mqtt Subscribed");
				return;
			}
			log.atWarn()
				.addKeyValue("reason_codes", Arrays.toString(codes))
				.log("Mqtt Subscribe Rejected");
		} catch (MqttException | RuntimeException e) {
			log.atWarn()
				.setCause(e)
				.log("Mqtt Subscribe Failed");
		}
		retrySubscribe();
	}

	@Override
	public void connectComplete(boolean reconnect, String serverUri) {
		log.atInfo()
			.addKeyValue("reconnect", reconnect)
			.log("Mqtt Connected");
		connectExecutor.execute(this::subscribe);
	}

	/**
	 * 메시지 수신 시 해당 토픽을 담당하는 스레드가 메시지를 처리한다.
	 */
	@Override
	public void messageArrived(String topic, MqttMessage message) {
		log.atDebug()
			.addKeyValue("topic", topic)
			.log("Mqtt Message Arrived");
		var handler = handlers.get(topic);
		if (handler == null) {
			log.atWarn()
				.addKeyValue("topic", topic)
				.log("Mqtt Unknown Topic");
			return;
		}
		try {
			executors.get(topic).execute(() -> handleSafety(handler, topic, message));
		} catch (RejectedExecutionException e) {
			log.atWarn()
				.addKeyValue("topic", topic)
				.log("Mqtt Message Dropped");
		}
	}

	/**
	 * 핸들러의 메시지 처리를 감싸 예외 처리하는 메서드
	 */
	private void handleSafety(MqttMessageHandler handler, String topic, MqttMessage message) {
		try {
			handler.handle(message);
		} catch (RuntimeException e) {
			log.atError()
				.addKeyValue("topic", topic)
				.setCause(e)
				.log("Mqtt Message Handling Failed");
		}
	}

	@Override
	public void disconnected(MqttDisconnectResponse disconnectResponse) {
		log.atInfo()
			.addKeyValue("reason", disconnectResponse.getReasonString())
			.addKeyValue("return_code", disconnectResponse.getReturnCode())
			.setCause(disconnectResponse.getException())
			.log("Mqtt Disconnected");
	}

	@Override
	public void mqttErrorOccurred(MqttException exception) {
		log.atWarn()
			.setCause(exception)
			.log("Mqtt Error Occurred");
	}

	@Override
	public void deliveryComplete(IMqttToken token) {
		// 사용하지 않는다.
	}

	@Override
	public void authPacketArrived(int reasonCode, org.eclipse.paho.mqttv5.common.packet.MqttProperties properties) {
		// 사용하지 않는다.
	}

	@Override
	public void stop() {
		running = false;
		connectExecutor.shutdown();
		try {
			if (client.isConnected()) {
				client.disconnect();
			}
		} catch (MqttException e) {
			log.atWarn()
				.setCause(e)
				.log("Mqtt Disconnect Failed");
		}
		try {
			client.close();
		} catch (MqttException e) {
			log.atWarn()
				.setCause(e)
				.log("Mqtt Close Failed");
		}
		executors.values().forEach(ExecutorService::shutdown);
		awaitExecutors();
	}

	@Override
	public boolean isRunning() {
		return running;
	}

	private MqttSubscription[] subscriptions() {
		return handlers.keySet().stream()
			.map(topic -> new MqttSubscription(topic, properties.qos()))
			.toArray(MqttSubscription[]::new);
	}

	private void retrySubscribe() {
		if (running && client.isConnected()) {
			connectExecutor.schedule(this::subscribe, CONNECT_RETRY_SECONDS, TimeUnit.SECONDS);
		}
	}

	private void awaitExecutors() {
		long deadline = System.nanoTime()
			+ TimeUnit.SECONDS.toNanos(STOP_WAIT_SECONDS);
		for (var entry : executors.entrySet()) {
			try {
				long remaining = Math.max(deadline - System.nanoTime(), 0L);
				if (!entry.getValue().awaitTermination(remaining, TimeUnit.NANOSECONDS)) {
					var dropped = entry.getValue().shutdownNow().size();
					log.atWarn()
						.addKeyValue("topic", entry.getKey())
						.addKeyValue("dropped", dropped)
						.log("Mqtt Executor Not Terminated");
				}
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				executors.values().forEach(ExecutorService::shutdownNow);
				return;
			}
		}
	}
}
