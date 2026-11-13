package com.ssafy.allblue.connection.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.ssafy.allblue.common.domain.ConnectionState;

class ConnectionEventSegmentTest {

	static final Instant START = Instant.parse("2026-10-10T09:00:00.000Z");

	@DisplayName("end가 null이면 진행 중인 구간이다.")
	@Test
	void isOngoingWhenEndIsNull() {
		// given
		var segment = new ConnectionEventSegment(ConnectionState.NORMAL, START, null);

		// when & then
		assertThat(segment.ongoing()).isTrue();
	}

	@DisplayName("end가 있으면 진행 중인 구간이 아니다.")
	@Test
	void isNotOngoingWhenEndExists() {
		// given
		var segment = new ConnectionEventSegment(
			ConnectionState.NORMAL, START, START.plusSeconds(10));

		// when & then
		assertThat(segment.ongoing()).isFalse();
	}

	@DisplayName("끝난 구간의 길이는 now와 상관없이 end - start이다.")
	@Test
	void durationOfFinishedSegmentIgnoresNow() {
		// given
		var segment = new ConnectionEventSegment(
			ConnectionState.DISCONNECTED, START, START.plusSeconds(10));

		// when
		var duration = segment.duration(START.plusSeconds(999));

		// then
		assertThat(duration).isEqualTo(Duration.ofSeconds(10));
	}

	@DisplayName("진행 중인 구간의 길이는 now - start이다.")
	@Test
	void durationOfOngoingSegmentUsesNow() {
		// given
		var segment = new ConnectionEventSegment(ConnectionState.NORMAL, START, null);

		// when
		var duration = segment.duration(START.plusMillis(2_500));

		// then
		assertThat(duration).isEqualTo(Duration.ofMillis(2_500));
	}
}
