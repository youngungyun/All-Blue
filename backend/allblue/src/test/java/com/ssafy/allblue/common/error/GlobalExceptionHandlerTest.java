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
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;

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

		@GetMapping("/test/storage")
		void storage() {
			throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE,
				new IllegalStateException("s3 down"), "이미지를 저장하지 못했습니다.");
		}

		@GetMapping("/test/multipart")
		void multipart() {
			throw new MultipartException("broken");
		}

		@GetMapping("/test/too-large")
		void tooLarge() {
			throw new MaxUploadSizeExceededException(1024L);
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
		assertThat(result).bodyJson().extractingPath("$.code")
			.isEqualTo("INTERNAL_SERVER_ERROR");
		assertThat(result).bodyJson().extractingPath("$.detail")
			.isEqualTo(ErrorCode.INTERNAL_SERVER_ERROR.getDetail());
	}

	@DisplayName("예상하지 못한 예외는 내부 메시지를 숨기고 INTERNAL_SERVER_ERROR로 응답한다.")
	@Test
	void unexpectedException() {
		// when
		var result = mvc.get().uri("/test/unexpected").exchange();

		// then
		assertThat(result)
			.hasStatus(HttpStatus.INTERNAL_SERVER_ERROR);
		assertThat(result).bodyJson().extractingPath("$.code")
			.isEqualTo("INTERNAL_SERVER_ERROR");
		assertThat(result).bodyJson().extractingPath("$.detail")
			.isEqualTo(ErrorCode.INTERNAL_SERVER_ERROR.getDetail());
	}

	@DisplayName("저장소 장애는 502와 STORAGE_UNAVAILABLE로 응답하고, 원인 예외를 담아 ERROR 로그를 남긴다.")
	@Test
	void storageUnavailable() {
		// when
		var result = mvc.get().uri("/test/storage").exchange();

		// then
		assertThat(result)
			.hasStatus(HttpStatus.BAD_GATEWAY);
		assertThat(result).bodyJson().extractingPath("$.code")
			.isEqualTo("STORAGE_UNAVAILABLE");
		assertThat(result).bodyJson().extractingPath("$.title")
			.isEqualTo("Bad Gateway");
		assertThat(result).bodyJson().extractingPath("$.detail")
			.isEqualTo("이미지를 저장하지 못했습니다.");
		assertThat(logs.list).singleElement().satisfies(event -> {
			assertThat(event.getLevel()).isEqualTo(Level.ERROR);
			assertThat(event.getThrowableProxy().getCause().getClassName())
				.isEqualTo(IllegalStateException.class.getName());
		});
	}

	@DisplayName("깨진 multipart 요청은 500이 아니라 400과 INVALID_REQUEST로 응답하고 로그를 남기지 않는다.")
	@Test
	void malformedMultipart() {
		// when
		var result = mvc.get().uri("/test/multipart").exchange();

		// then
		assertThat(result)
			.hasStatus(HttpStatus.BAD_REQUEST);
		assertThat(result).bodyJson().extractingPath("$.code")
			.isEqualTo("INVALID_REQUEST");
		assertThat(result).bodyJson().extractingPath("$.detail")
			.isEqualTo("Multipart 요청이 올바르지 않습니다.");
		assertThat(logs.list).isEmpty();
	}

	@DisplayName("업로드 용량 초과는 multipart 처리기가 아니라 스프링의 처리에 따라 413으로 응답한다.")
	@Test
	void uploadTooLarge() {
		// when
		var result = mvc.get().uri("/test/too-large").exchange();

		// then
		assertThat(result)
			.hasStatus(HttpStatus.CONTENT_TOO_LARGE);
		assertThat(logs.list).isEmpty();
	}

	@DisplayName("이미 응답이 나가는 중이면 오류 본문을 쓰지 않고 ERROR 로그만 남긴다.")
	@Test
	void skipsBodyWhenResponseCommitted() {
		// given
		var handler = new GlobalExceptionHandler();
		var request = new MockHttpServletRequest("GET", "/api/collections/export");
		var response = new MockHttpServletResponse();
		response.setCommitted(true);

		// when
		var problem = handler.handleUnexpected(new IllegalStateException("boom"), request, response);

		// then
		assertThat(problem).isNull();
		assertThat(logs.list).singleElement().satisfies(event -> {
			assertThat(event.getLevel()).isEqualTo(Level.ERROR);
			assertThat(event.getMessage()).isEqualTo("Unexpected Exception");
			assertThat(event.getKeyValuePairs())
				.extracting(kv -> kv.key, kv -> kv.value)
				.containsExactly(tuple("path", "/api/collections/export"));
		});
	}

	@DisplayName("응답이 나가기 전이면 INTERNAL_SERVER_ERROR 오류 본문을 돌려준다.")
	@Test
	void returnsProblemWhenResponseNotCommitted() {
		// given
		var handler = new GlobalExceptionHandler();
		var request = new MockHttpServletRequest("GET", "/api/collections/export");
		var response = new MockHttpServletResponse();

		// when
		var problem = handler.handleUnexpected(new IllegalStateException("boom"), request, response);

		// then
		assertThat(problem).isNotNull();
		assertThat(problem.getStatus()).isEqualTo(500);
		assertThat(problem.getDetail()).isEqualTo(ErrorCode.INTERNAL_SERVER_ERROR.getDetail());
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
