package com.ssafy.allblue.common.error;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum ErrorCode {

	INVALID_REQUEST(HttpStatus.BAD_REQUEST,
		"Bad Request", "요청 값이 올바르지 않습니다."),
	NOT_FOUND(HttpStatus.NOT_FOUND,
		"Not Found", "요청한 리소스를 찾을 수 없습니다."),
	METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED,
		"Method Not Allowed", "지원하지 않는 메서드입니다."),
	INTERNAL_SERVER_ERROR(HttpStatus.INTERNAL_SERVER_ERROR,
		"Internal Server Error", "요청을 처리하는 중 서버 오류가 발생했습니다."),
	STORAGE_UNAVAILABLE(HttpStatus.BAD_GATEWAY,
		"Bad Gateway", "이미지 저장소에 연결하지 못했습니다.");

	private final HttpStatus status;
	private final String title;
	private final String detail;

	/**
	 * {@link HttpStatus} 기반으로 ErrorCode를 응답하는 메서드
	 * 해당하는 ErrorCode가 없는 경우 적합한 ErrorCode를 응답한다.
	 */
	public static ErrorCode fromStatus(HttpStatusCode status) {
		for (var code : values()) {
			if (code.status.value() == status.value()) {
				return code;
			}
		}
		return status.is4xxClientError() ? INVALID_REQUEST : INTERNAL_SERVER_ERROR;
	}
}
