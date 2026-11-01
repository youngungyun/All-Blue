package com.ssafy.allblue.stream.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.time.Instant;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.ssafy.allblue.stream.StreamEventNames;
import com.ssafy.allblue.stream.dto.PingEventData;
import com.ssafy.allblue.support.MutableClock;
import com.ssafy.allblue.support.TestProperties;

import tools.jackson.databind.json.JsonMapper;

/**
 * 연결 목록 관리와 송신 스레드의 실패 처리를 확인한다.
 * 실제로 어떤 텍스트가 나가는지는 StreamControllerTest가 확인한다.
 */
class StreamServiceTest {

	static final Instant NOW = Instant.parse("2026-10-19T00:35:00Z");

	StreamService service;

	@BeforeEach
	void setup() {
		service = new StreamService(new MutableClock(NOW), TestProperties.stream(), JsonMapper.builder().build());
	}

	@AfterEach
	void tearDown() {
		// 테스트마다 송신 스레드를 정리한다
		service.closeAll();
	}

	int connections() {
		return ((Set<?>)ReflectionTestUtils.getField(service, "emitters")).size();
	}

	@DisplayName("연결하면 설정한 유지 시간으로 연결을 만들고 목록에 넣는다.")
	@Test
	void registersConnectionWithTimeout() {
		// when
		var emitter = service.connect();

		// then
		assertThat(emitter.getTimeout()).isEqualTo(Duration.ofMinutes(30).toMillis());
		assertThat(connections()).isEqualTo(1);
	}

	@DisplayName("연결이 없으면 보낼 이벤트가 있어도 예외 없이 넘어간다.")
	@Test
	void ignoresBroadcastWithoutConnections() {
		assertThatCode(() -> service.broadcast(StreamEventNames.STATE, new PingEventData(NOW)))
			.doesNotThrowAnyException();
	}

	@DisplayName("이미 닫힌 연결은 보내기에 실패하면 목록에서 뺀다.")
	@Test
	void removesClosedConnectionOnSend() {
		// given
		service.connect().complete();
		assertThat(connections()).isEqualTo(1);

		// when
		service.ping();

		// then
		await().atMost(Duration.ofSeconds(5)).until(() -> connections() == 0);
	}

	@DisplayName("닫힌 연결을 빼더라도 열린 연결은 목록에 남긴다.")
	@Test
	void keepsOpenConnection() {
		// given
		service.connect().complete();
		service.connect();

		// when
		service.ping();

		// then
		await().atMost(Duration.ofSeconds(5)).until(() -> connections() == 1);
	}

	@DisplayName("모두 닫으면 모든 연결을 완료하고 목록을 비운다.")
	@Test
	void closesAllConnections() {
		// given
		var first = service.connect();
		var second = service.connect();

		// when
		service.closeAll();

		// then
		assertThat(connections()).isZero();
		assertThatThrownBy(() -> first.send(SseEmitter.event().name(StreamEventNames.PING)))
			.isInstanceOf(IllegalStateException.class);
		assertThatThrownBy(() -> second.send(SseEmitter.event().name(StreamEventNames.PING)))
			.isInstanceOf(IllegalStateException.class);
	}

	@DisplayName("송신 스레드가 멈춘 뒤에는 이벤트를 버리고 예외를 던지지 않는다.")
	@Test
	void dropsEventAfterSenderStopped() {
		// given
		service.closeAll();
		service.connect();

		// when & then
		assertThatCode(() -> service.ping()).doesNotThrowAnyException();
	}
}
