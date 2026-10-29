package com.ssafy.allblue.connection.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "NORMAL: 정상, DELAYED: 지연, DISCONNECTED: 끊김, "
	+ "UNKNOWN: 알 수 없음(서버가 판단 불가능)")
public enum ConnectionStatus {
	NORMAL,
	DELAYED,
	DISCONNECTED,
	UNKNOWN,
}
