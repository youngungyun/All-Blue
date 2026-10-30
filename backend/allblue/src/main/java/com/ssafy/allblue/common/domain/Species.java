package com.ssafy.allblue.common.domain;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum Species {

	STARFISH("불가사리"),
	SEA_URCHIN("성게");

	private final String label;
}
