package com.ssafy.allblue.common.domain;

import java.time.temporal.ChronoUnit;

import com.fasterxml.jackson.annotation.JsonValue;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum Range {
	DAY_7("7d", 7, ChronoUnit.DAYS),
	DAY_30("30d", 30, ChronoUnit.DAYS);

	@JsonValue
	private final String code;
	private final Integer value;
	private final ChronoUnit unit;

	/**
	 * code로부터 Enum을 찾는다.
	 * @throws IllegalArgumentException code가 일치하는 Enum이 없으면 예외를 던진다.
	 */
	public static Range fromCode(String code) throws IllegalArgumentException {
		for (var range : Range.values()) {
			if (range.code.equals(code)) {
				return range;
			}
		}
		throw new IllegalArgumentException("Unknown Code: " + code);
	}
}
