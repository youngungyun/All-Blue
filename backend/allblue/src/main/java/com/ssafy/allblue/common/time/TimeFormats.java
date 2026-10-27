package com.ssafy.allblue.common.time;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

import lombok.NoArgsConstructor;

/**
 * API 시각 형식 명세에 맞는 포매팅을 위해 사전 정의한 클래스
 * 명세: ISO_8601, KST 시간대, 밀리초는 3자리 (e.g. 2026-10-27T13:27:30.542+09:00)
 */
@NoArgsConstructor
public final class TimeFormats {

	public static final ZoneId KST = ZoneId.of("Asia/Seoul");
	public static final DateTimeFormatter API_DATE_TIME =
		DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSSxxx");
}
