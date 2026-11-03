package com.ssafy.allblue.stream.service;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.ssafy.allblue.config.properties.StreamProperties;
import com.ssafy.allblue.stream.StreamEventNames;
import com.ssafy.allblue.stream.dto.PingEventData;

import lombok.extern.slf4j.Slf4j;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

@Slf4j
@Service
public class StreamService {

	private final Clock clock;
	private final StreamProperties properties;
	private final JsonMapper mapper;
	private final Set<SseEmitter> emitters = ConcurrentHashMap.newKeySet();

	/**
	 * 이벤트 전송 전용 스레드
	 * 느린 브라우저 때문에 MQTT 처리 스레드가 막히지 않게 되고, 보낸 순서를 지킨다.
	 */
	private final ExecutorService sender;

	public StreamService(Clock clock, StreamProperties properties, JsonMapper mapper) {
		this.clock = clock;
		this.properties = properties;
		this.mapper = mapper;
		this.sender = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MICROSECONDS,
			new ArrayBlockingQueue<>(properties.queueCapacity()),
			runnable -> new Thread(runnable, "sse-sender"));
	}

	public SseEmitter connect() {
		var emitter = new SseEmitter(properties.timeout().toMillis());
		// 시간이 다 되면 정상 종료한다.
		emitter.onCompletion(() -> emitters.remove(emitter));

		emitter.onTimeout(emitter::complete);
		emitter.onError(e -> emitters.remove(emitter));

		try {
			emitter.send(SseEmitter.event()
				.reconnectTime(properties.reconnectTime().toMillis())
				.name(StreamEventNames.PING)
				.data(pingData(), MediaType.APPLICATION_JSON));
		} catch (IOException e) {
			emitter.completeWithError(e);
			return emitter;
		}
		emitters.add(emitter);
		log.atDebug()
			.addKeyValue("connections", emitters.size())
			.log("SSE Connected");
		return emitter;
	}

	/**
	 * sender 스레드가 모든 연결에 이벤트를 보낸다.
	 */
	public void broadcast(String name, Object data) {
		if (emitters.isEmpty()) {
			return;
		}
		try {
			sender.execute(() -> sendToAll(name, data));
		} catch (RejectedExecutionException e) {
			log.atWarn()
				.addKeyValue("event", name)
				.log("SSE Event Dropped");
		}
	}

	public void ping() {
		broadcast(StreamEventNames.PING, pingData());
	}

	@EventListener(ContextClosedEvent.class)
	public void closeAll() {
		sender.shutdownNow();
		emitters.forEach(SseEmitter::complete);
		emitters.clear();
	}

	private void sendToAll(String name, Object data) {
		String json;
		try {
			// 연결 수와 상관없이 한 번만 직렬화한다.
			// emitter.send()는 직렬화 실패도 IllegalStateException으로 감싸서 끊긴 연결과 구분되지 않으므로,
			// 보내기 전에 직렬화해 실패하면 어떤 연결도 건드리지 않고 이 이벤트만 버린다.
			json = mapper.writeValueAsString(data);
		} catch (JacksonException e) {
			log.atError()
				.addKeyValue("event", name)
				.setCause(e)
				.log("SSE Serialization Failed");
			return;
		}
		for (var emitter : emitters) {
			try {
				emitter.send(SseEmitter.event().name(name).data(json));
			} catch (IOException | IllegalStateException e) {
				// 브라우저가 끊었거나 이미 닫힌 연결이다. 다음 이벤트부터 보내지 않도록 바로 뺀다.
				emitters.remove(emitter);
			}
		}
	}

	private PingEventData pingData() {
		return new PingEventData(Instant.now(clock));
	}
}
