package com.ssafy.allblue.common.domain;

import java.util.Locale;

import com.fasterxml.jackson.annotation.JsonValue;

public enum RcCommand {

	FORWARD,
	BACKWARD,
	LEFT,
	RIGHT,
	UP,
	DOWN,
	STOP,
	NO_SIGNAL;

	/**
	 * 응답에는 명세대로 소문자로 내보낸다.
	 */
	@JsonValue
	public String code() {
		return name().toLowerCase(Locale.ROOT);
	}
}
