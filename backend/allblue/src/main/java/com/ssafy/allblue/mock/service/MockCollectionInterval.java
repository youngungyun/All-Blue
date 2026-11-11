package com.ssafy.allblue.mock.service;

import java.time.Duration;
import java.util.Locale;

import com.fasterxml.jackson.annotation.JsonValue;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * 목 수거 기록을 만드는 간격. 시연 길이에 맞춰 고른다.
 */
@Getter
@RequiredArgsConstructor
public enum MockCollectionInterval {

	FAST(Duration.ofSeconds(10)),
	NORMAL(Duration.ofSeconds(30)),
	SLOW(Duration.ofMinutes(1));

	private final Duration period;

	@JsonValue
	public String code() {
		return name().toLowerCase(Locale.ROOT);
	}
}
