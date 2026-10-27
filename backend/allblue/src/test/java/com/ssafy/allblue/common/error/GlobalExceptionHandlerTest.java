package com.ssafy.allblue.common.error;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.allblue.config.JacksonConfig;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

@WebMvcTest(GlobalExceptionHandlerTest.ThrowingController.class)
@Import({
	GlobalExceptionHandlerTest.ThrowingController.class,
	JacksonConfig.class
})
class GlobalExceptionHandlerTest {

	private Logger logger;
	private ListAppender<ILoggingEvent> logs;

	@Autowired
	MockMvcTester mvc;

	@BeforeEach
	void attachAppender() {
		logger = (Logger)LoggerFactory.getLogger(GlobalExceptionHandler.class);
		logs = new ListAppender<>();
		logs.start();
		logger.addAppender(logs);
	}

	@AfterEach
	void detachAppender() {
		logger.detachAppender(logs);
	}

	@RestController
	static class ThrowingController {

		@GetMapping("/test/not-found")
		void notFound() {
			throw new BusinessException(ErrorCode.NOT_FOUND,
				"로봇 7번을 찾을 수 없습니다.");
		}

		@GetMapping("/test/internal")
		void internal() {
			throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR);
		}

		@GetMapping("/test/unexpected")
		void unexpected() {
			throw new IllegalStateException("boom");
		}
	}

	@DisplayName("BusinessException은 ErrorCode의 상태•제목과 던질 때 준 detail로 응답한다.")
	@Test
	void businessException() {
		// given
		var result = mvc.get().uri("/test/not-found").exchange();

		// when
		assertThat(result)
			.hasStatus(HttpStatus.NOT_FOUND);

		// then
		assertThat(result).bodyJson().extractingPath("$.code")
			.isEqualTo("NOT_FOUND");
		assertThat(result).bodyJson().extractingPath("$.title")
			.isEqualTo("Not Found");
		assertThat(result).bodyJson().extractingPath("$.detail")
			.isEqualTo("로봇 7번을 찾을 수 없습니다.");
	}

	@DisplayName("5XX BusinessException은 code, path, 원인 예외와 함께 ERROR 로그를 남긴다.")
	@Test
	void logServerBusinessException() {
		// when
		mvc.get().uri("/test/internal").exchange();

		// then
		assertThat(logs.list).singleElement().satisfies(event -> {
			assertThat(event.getLevel()).isEqualTo(Level.ERROR);
			assertThat(event.getMessage()).isEqualTo("Business Exception");
			assertThat(event.getKeyValuePairs())
				.extracting(kv -> kv.key, kv -> kv.value)
				.containsExactlyInAnyOrder(
					tuple("code", "INTERNAL_SERVER_ERROR"),
					tuple("path", "/test/internal")
				);
			assertThat(event.getThrowableProxy().getClassName())
				.isEqualTo(BusinessException.class.getName());
		});
	}

	@DisplayName("4XX BusinessException은 로그를 남기지 않는다.")
	@Test
	void noLogForClientBusinessException() {
		// when
		mvc.get().uri("/test/not-found").exchange();

		// then
		assertThat(logs.list).isEmpty();
	}

	@DisplayName("5XX Business Exception은 ErrorCode의 기본 detail로 응답한다.")
	@Test
	void serverBusinessException() {
		// when
		var result = mvc.get().uri("/test/internal").exchange();

		// then
		assertThat(result)
			.hasStatus(HttpStatus.INTERNAL_SERVER_ERROR);
	}

	@DisplayName("예상하지 못한 예외는 내부 메시지를 숨기고 INTERNAL_SERVER_ERROR로 응답한다.")
	@Test
	void unexpectedException() {
		// when
		var result = mvc.get().uri("/test/unexpected").exchange();

		// then
		assertThat(result)
			.hasStatus(HttpStatus.INTERNAL_SERVER_ERROR);
	}

	@DisplayName("예상하지 못한 예외는 path와 원인 예외와 함께 ERROR 로그를 남긴다.")
	@Test
	void logUnexpectedException() {
		// when
		mvc.get().uri("/test/unexpected").exchange();

		// then
		assertThat(logs.list).singleElement().satisfies(event -> {
			assertThat(event.getLevel()).isEqualTo(Level.ERROR);
			assertThat(event.getMessage()).isEqualTo("Unexpected Exception");
			assertThat(event.getThrowableProxy().getClassName())
				.isEqualTo(IllegalStateException.class.getName());
		});
	}

	@DisplayName("스프링이 던지는 예외에도 code 필드가 붙는다.")
	@Test
	void springException() {
		// when
		var result = mvc.post().uri("/test/not-found").exchange();

		// then
		assertThat(result)
			.hasStatus(HttpStatus.METHOD_NOT_ALLOWED);
		assertThat(result).bodyJson().extractingPath("$.code")
			.isEqualTo("METHOD_NOT_ALLOWED");
	}

	@DisplayName("없는 경로는 404와 NOT_FOUND code로 응답한다.")
	@Test
	void noResources() {
		// when
		var result = mvc.get().uri("/test/nowhere").exchange();

		// then
		assertThat(result)
			.hasStatus(HttpStatus.NOT_FOUND);
	}
}
