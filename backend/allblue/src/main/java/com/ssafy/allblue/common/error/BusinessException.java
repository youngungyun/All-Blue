package com.ssafy.allblue.common.error;

import lombok.Getter;

@Getter
public class BusinessException extends RuntimeException {

	private final ErrorCode errorCode;

	public BusinessException(ErrorCode errorCode) {
		this(errorCode, errorCode.getDetail());
	}

	public BusinessException(ErrorCode errorCode, String detail) {
		super(detail);
		this.errorCode = errorCode;
	}

	public BusinessException(ErrorCode errorCode, Throwable cause, String detail) {
		super(detail, cause);
		this.errorCode = errorCode;
	}
}
