package com.ssafy.allblue.common.error;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;

/**
 * 모든 오류를 RFC 9457 표준 ProblemDetails + 오류 종류를 나타내는 code 필드로 응답한다.
 * 5XX대 예외에는 ERROR 로그와 함께 요청 URI를 남긴다.
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

	private static final String CODE = "code";
	private static final String PATH = "path";

	private static ProblemDetail problem(ErrorCode errorCode) {
		return problem(errorCode, errorCode.getDetail());
	}

	private static ProblemDetail problem(ErrorCode errorCode, String detail) {
		var problem = ProblemDetail.forStatusAndDetail(errorCode.getStatus(), detail);
		problem.setTitle(errorCode.getTitle());
		problem.setProperty(CODE, errorCode.name());
		return problem;
	}

	/**
	 * 비즈니스 예외에 대한 처리
	 * 5XX번대 에러만 ERROR 로그를 남긴다.
	 */
	@ExceptionHandler(BusinessException.class)
	public ProblemDetail handleBusiness(BusinessException ex, HttpServletRequest request) {
		var errorCode = ex.getErrorCode();
		if (errorCode.getStatus().is5xxServerError()) {
			log.atError()
				.addKeyValue(CODE, errorCode.name())
				.addKeyValue(PATH, request.getRequestURI())
				.setCause(ex)
				.log("Business Exception");
		}
		return problem(errorCode, ex.getMessage());
	}

	/**
	 * 이미지 관련 예외 시 400 응답
	 */
	@ExceptionHandler(MultipartException.class)
	public ProblemDetail handleMultipart(MultipartException ex) {
		return problem(ErrorCode.INVALID_REQUEST, "Multipart 요청이 올바르지 않습니다.");
	}

	/**
	 * 예상하지 못한 예외에 대한 처리
	 */
	@ExceptionHandler(Exception.class)
	public ProblemDetail handleUnexpected(Exception ex,
		HttpServletRequest request, HttpServletResponse response) {
		log.atError()
			.addKeyValue(PATH, request.getRequestURI())
			.setCause(ex)
			.log("Unexpected Exception");
		// 이미 응답이 나가는 중
		if (response.isCommitted()) {
			return null;
		}
		return problem(ErrorCode.INTERNAL_SERVER_ERROR);
	}

	@Override
	protected @Nullable ResponseEntity<Object> handleExceptionInternal(Exception ex, @Nullable Object body,
		HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
		var response = super.handleExceptionInternal(
			ex, body, headers, statusCode, request);
		if (response != null && response.getBody() instanceof ProblemDetail problemDetail) {
			problemDetail.setProperty(CODE, ErrorCode.fromStatus(statusCode).name());
		}
		return response;
	}
}
