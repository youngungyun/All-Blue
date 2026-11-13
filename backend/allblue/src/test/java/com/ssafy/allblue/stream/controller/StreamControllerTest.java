package com.ssafy.allblue.stream.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.ssafy.allblue.collection.event.CollectionSavedEvent;
import com.ssafy.allblue.common.domain.ConnectionState;
import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.config.JacksonConfig;
import com.ssafy.allblue.config.properties.StreamProperties;
import com.ssafy.allblue.connection.event.ConnectionStateChangedEvent;
import com.ssafy.allblue.connection.event.HeartbeatReceivedEvent;
import com.ssafy.allblue.robot.event.RobotStateSavedEvent;
import com.ssafy.allblue.stream.StreamEventNames;
import com.ssafy.allblue.stream.listener.StreamEventListener;
import com.ssafy.allblue.stream.service.StreamService;

/**
 * 브라우저가 실제로 받는 SSE 텍스트(retry, event, data의 JSON 형식)를 확인한다.
 * 도메인 이벤트를 발행해 리스너, 서비스, 송신 스레드, Jackson 설정까지 함께 거친다.
 */
@WebMvcTest(StreamController.class)
@Import({
	StreamService.class,
	StreamEventListener.class,
	JacksonConfig.class,
	StreamControllerTest.FixedClockConfig.class
})
class StreamControllerTest {

	// 2026-10-19 09:35:00 KST
	static final Instant NOW = Instant.parse("2026-10-19T00:35:00Z");
	static final String NOW_KST = "2026-10-19T09:35:00.000+09:00";

	@TestConfiguration
	@EnableConfigurationProperties(StreamProperties.class)
	static class FixedClockConfig {

		@Bean
		Clock clock() {
			return Clock.fixed(NOW, ZoneOffset.UTC);
		}
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	StreamService service;

	@Autowired
	ApplicationEventPublisher publisher;

	/**
	 * 컨텍스트가 테스트끼리 공유되므로 송신 스레드는 살려 두고 이 테스트의 연결만 닫는다.
	 * closeAll()은 송신 스레드까지 멈춰서 다음 테스트가 이벤트를 받지 못한다.
	 */
	@AfterEach
	@SuppressWarnings("unchecked")
	void disconnectAll() {
		var emitters = (Set<SseEmitter>)ReflectionTestUtils.getField(service, "emitters");
		emitters.forEach(SseEmitter::complete);
		emitters.clear();
	}

	MockHttpServletResponse connect() throws Exception {
		var result = mvc.perform(get("/api/stream").accept(MediaType.TEXT_EVENT_STREAM))
			.andExpect(request().asyncStarted())
			.andReturn();
		return result.getResponse();
	}

	String body(MockHttpServletResponse response) throws Exception {
		return response.getContentAsString(StandardCharsets.UTF_8);
	}

	void awaitBodyContains(MockHttpServletResponse response, String text) {
		await().atMost(Duration.ofSeconds(5)).until(() -> body(response).contains(text));
	}

	@DisplayName("연결하면 SSE 응답을 열고 retry 3000과 첫 ping을 보낸다.")
	@Test
	void sendsRetryAndPingOnConnect() throws Exception {
		// when
		var response = connect();

		// then
		assertThat(response.getContentType()).startsWith(MediaType.TEXT_EVENT_STREAM_VALUE);
		assertThat(response.getHeader("X-Accel-Buffering")).isEqualTo("no");
		assertThat(body(response)).isEqualTo("""
			retry:3000
			event:ping
			data:{"server_time":"%s"}

			""".formatted(NOW_KST));
	}

	@DisplayName("로봇 상태가 저장되면 snake_case, KST 시각, 소문자 rc로 state 이벤트를 보낸다.")
	@Test
	void sendsStateEvent() throws Exception {
		// given
		var response = connect();

		// when
		publisher.publishEvent(new RobotStateSavedEvent(
			NOW, 2.35f, new Quaternion(0.9987f, 0.0123f, -0.0241f, 0.0432f), RcCommand.FORWARD));

		// then
		awaitBodyContains(response, "event:" + StreamEventNames.STATE);
		assertThat(body(response)).contains("""
			event:state
			data:{"ts":"%s","depth_m":2.35,"q":{"w":0.9987,"x":0.0123,"y":-0.0241,"z":0.0432},"rc":"forward"}

			""".formatted(NOW_KST));
	}

	@DisplayName("센서 값이 없으면 depth_m과 q를 null로 보낸다.")
	@Test
	void sendsNullSensorValues() throws Exception {
		// given
		var response = connect();

		// when
		publisher.publishEvent(new RobotStateSavedEvent(NOW, null, null, RcCommand.NO_SIGNAL));

		// then
		awaitBodyContains(response, "event:state");
		assertThat(body(response)).contains("""
			data:{"ts":"%s","depth_m":null,"q":null,"rc":"no_signal"}
			""".formatted(NOW_KST));
	}

	@DisplayName("연결 상태가 바뀌면 소문자 상태로 connection 이벤트를 보낸다.")
	@Test
	void sendsConnectionEvent() throws Exception {
		// given
		var response = connect();

		// when
		publisher.publishEvent(new ConnectionStateChangedEvent(ConnectionState.DISCONNECTED, NOW));

		// then
		awaitBodyContains(response, "event:connection");
		assertThat(body(response)).contains("""
			event:connection
			data:{"state":"disconnected","changed_at":"%s"}
			""".formatted(NOW_KST));
	}

	@DisplayName("수거 기록이 저장되면 id, event_id와 소문자 종으로 collection 이벤트를 보낸다.")
	@Test
	void sendsCollectionEvent() throws Exception {
		// given
		var response = connect();
		var eventId = UUID.fromString("b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d");

		// when
		publisher.publishEvent(new CollectionSavedEvent(1523L, eventId, NOW, Species.SEA_URCHIN, 2.35f));

		// then
		awaitBodyContains(response, "event:collection");
		assertThat(body(response)).contains("""
			event:collection
			data:{"id":1523,"event_id":"%s","collected_at":"%s","species":"sea_urchin","depth_m":2.35}
			""".formatted(eventId, NOW_KST));
	}

	@DisplayName("heartbeat를 받으면 받은 시각으로 heartbeat 이벤트를 보낸다.")
	@Test
	void sendsHeartbeatEvent() throws Exception {
		// given
		var response = connect();

		// when
		publisher.publishEvent(new HeartbeatReceivedEvent(NOW));

		// then
		awaitBodyContains(response, "event:heartbeat");
		assertThat(body(response)).contains("""
			event:heartbeat
			data:{"received_at":"%s"}
			""".formatted(NOW_KST));
	}

	@DisplayName("연결된 모든 브라우저에 같은 이벤트를 보낸다.")
	@Test
	void sendsToAllConnections() throws Exception {
		// given
		var first = connect();
		var second = connect();

		// when
		publisher.publishEvent(new ConnectionStateChangedEvent(ConnectionState.NORMAL, NOW));

		// then
		awaitBodyContains(first, "event:connection");
		awaitBodyContains(second, "event:connection");
	}

	@DisplayName("직렬화할 수 없는 데이터를 만나도 송신 스레드가 멈추지 않고 다음 이벤트를 보낸다.")
	@Test
	void keepsSendingAfterSerializationFailure() throws Exception {
		// given
		var response = connect();

		// when
		service.broadcast(StreamEventNames.STATE, new Unserializable("value"));
		service.ping();

		// then
		awaitBodyContains(response, "event:ping\ndata:{\"server_time\":\"" + NOW_KST + "\"}\n\nevent:ping");
	}

	/**
	 * 접근자가 예외를 던져 Jackson이 직렬화하지 못하는 데이터
	 */
	record Unserializable(String value) {

		@Override
		public String value() {
			throw new IllegalStateException("not serializable");
		}
	}
}
