package com.ssafy.allblue.common.error.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 오류 응답의 문서용 스키마. 실제 응답은 {@code ProblemDetail}이 만든다.
 */
@Schema(name = "ErrorResponse", description = "RFC 9457 ProblemDetail에 code 필드를 더한 오류 응답")
public record ErrorResponse(
	@Schema(example = "about:blank") String type,
	@Schema(example = "Bad Request") String title,
	@Schema(example = "400") int status,
	@Schema(example = "요청 값이 올바르지 않습니다.") String detail,
	@Schema(description = "프론트엔드는 문구가 아니라 이 값으로 분기한다.",
		example = "INVALID_REQUEST") String code
) {

}
