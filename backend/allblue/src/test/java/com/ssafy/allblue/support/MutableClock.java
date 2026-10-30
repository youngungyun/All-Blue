package com.ssafy.allblue.support;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

/**
 * Clock의 시간을 임의로 설정하기 위해 만든 테스트용 클래스
 */
public class MutableClock extends Clock {

	private volatile Instant now;

	public MutableClock(Instant start) {
		this.now = start;
	}

	public void advance(Duration duration) {
		now = now.plus(duration);
	}

	@Override
	public Instant instant() {
		return now;
	}

	@Override
	public Clock withZone(ZoneId zone) {
		return this;
	}

	@Override
	public ZoneId getZone() {
		return ZoneOffset.UTC;
	}
}
