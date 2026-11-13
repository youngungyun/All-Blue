package com.ssafy.allblue.connection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.ssafy.allblue.common.domain.ConnectionState;

class ConnectionSummaryCalculatorTest {

	static final Instant START = Instant.parse("2026-10-10T09:00:00.000Z");

	ConnectionSummaryCalculator calculator = new ConnectionSummaryCalculator();

	/**
	 * START로부터 offsetMs 만큼 지난 시각. null이면 진행 중인 구간의 end로 쓴다.
	 */
	static Instant at(Long offsetMs) {
		return offsetMs == null ? null : START.plusMillis(offsetMs);
	}

	static ConnectionEventSegment segment(ConnectionState state, long startMs, Long endMs) {
		return new ConnectionEventSegment(state, at(startMs), at(endMs));
	}

	@DisplayName("끊김이 없으면 끊김 관련 값은 0과 null이고 가동률은 1이다.")
	@Test
	void returnsZeroValuesWhenNoDisconnection() {
		// given
		var segments = List.of(segment(ConnectionState.NORMAL, 0, null));

		// when
		var result = calculator.calculateSummary(segments, at(100_000L));

		// then
		assertThat(result.uptimeRatio()).isCloseTo(1.0, within(1e-9));
		assertThat(result.disconnectCount()).isZero();
		assertThat(result.averageDisconnected()).isZero();
		assertThat(result.maxDisconnected()).isZero();
		assertThat(result.lastDisconnectedAt()).isNull();
		assertThat(result.isDisconnectingNow()).isFalse();
	}

	@DisplayName("전체가 UNKNOWN이면 가동률은 null이다.")
	@Test
	void uptimeRatioIsNullWhenAllUnknown() {
		// given
		var segments = List.of(segment(ConnectionState.UNKNOWN, 0, null));

		// when
		var result = calculator.calculateSummary(segments, at(100_000L));

		// then
		assertThat(result.uptimeRatio()).isNull();
		assertThat(result.disconnectCount()).isZero();
	}

	@DisplayName("UNKNOWN 구간은 가동률 분모에서 제외한다.")
	@Test
	void excludesUnknownFromUptimeDenominator() {
		// given
		var segments = List.of(
			segment(ConnectionState.UNKNOWN, 0, 60_000L),
			segment(ConnectionState.NORMAL, 60_000, null)
		);

		// when
		var result = calculator.calculateSummary(segments, at(160_000L));

		// then
		assertThat(result.uptimeRatio()).isCloseTo(1.0, within(1e-9));
	}

	@DisplayName("DELAYED는 가동으로 계산하고 DISCONNECTED만 가동에서 제외한다.")
	@Test
	void countsDelayedAsUptime() {
		// given
		var segments = List.of(
			segment(ConnectionState.NORMAL, 0, 60_000L),
			segment(ConnectionState.DELAYED, 60_000, 80_000L),
			segment(ConnectionState.DISCONNECTED, 80_000, 100_000L),
			segment(ConnectionState.NORMAL, 100_000, null)
		);

		// when
		var result = calculator.calculateSummary(segments, at(200_000L));

		// then
		// 전체 200초 중 끊김 20초 -> 0.9
		assertThat(result.uptimeRatio()).isCloseTo(0.9, within(1e-9));
		assertThat(result.disconnectCount()).isEqualTo(1);
		assertThat(result.averageDisconnected()).isEqualTo(20_000L);
		assertThat(result.maxDisconnected()).isEqualTo(20_000L);
		assertThat(result.lastDisconnectedAt()).isEqualTo(at(80_000L));
		assertThat(result.isDisconnectingNow()).isFalse();
	}

	@DisplayName("진행 중인 끊김은 now까지의 길이로 계산하고 ongoing이 true이다.")
	@Test
	void calculatesOngoingDisconnectionUntilNow() {
		// given
		var segments = List.of(
			segment(ConnectionState.NORMAL, 0, 60_000L),
			segment(ConnectionState.DISCONNECTED, 60_000, null)
		);

		// when
		var result = calculator.calculateSummary(segments, at(100_000L));

		// then
		assertThat(result.disconnectCount()).isEqualTo(1);
		assertThat(result.averageDisconnected()).isEqualTo(40_000L);
		assertThat(result.maxDisconnected()).isEqualTo(40_000L);
		assertThat(result.lastDisconnectedAt()).isEqualTo(at(60_000L));
		assertThat(result.isDisconnectingNow()).isTrue();
		assertThat(result.uptimeRatio()).isCloseTo(0.6, within(1e-9));
	}

	@DisplayName("끊김이 여러 번이면 평균은 반올림하고 최장은 최댓값, 마지막 끊김은 가장 늦은 구간이다.")
	@Test
	void calculatesAverageMaxAndLastWithMultipleDisconnections() {
		// given
		var segments = List.of(
			segment(ConnectionState.NORMAL, 0, 10_000L),
			segment(ConnectionState.DISCONNECTED, 10_000, 11_000L),
			segment(ConnectionState.NORMAL, 11_000, 20_000L),
			segment(ConnectionState.DISCONNECTED, 20_000, 22_001L),
			segment(ConnectionState.NORMAL, 22_001, null)
		);

		// when
		var result = calculator.calculateSummary(segments, at(30_000L));

		// then
		assertThat(result.disconnectCount()).isEqualTo(2);
		// (1000 + 2001) / 2 = 1500.5 -> 1501
		assertThat(result.averageDisconnected()).isEqualTo(1_501L);
		assertThat(result.maxDisconnected()).isEqualTo(2_001L);
		assertThat(result.lastDisconnectedAt()).isEqualTo(at(20_000L));
		assertThat(result.isDisconnectingNow()).isFalse();
	}

	@DisplayName("끊김만 있으면 가동률은 0이다.")
	@Test
	void uptimeRatioIsZeroWhenOnlyDisconnected() {
		// given
		var segments = List.of(segment(ConnectionState.DISCONNECTED, 0, null));

		// when
		var result = calculator.calculateSummary(segments, at(100_000L));

		// then
		assertThat(result.uptimeRatio()).isCloseTo(0.0, within(1e-9));
		assertThat(result.isDisconnectingNow()).isTrue();
	}

	@DisplayName("UNKNOWN 구간은 끊김 횟수에 포함하지 않는다.")
	@Test
	void doesNotCountUnknownAsDisconnection() {
		// given
		var segments = List.of(
			segment(ConnectionState.UNKNOWN, 0, 30_000L),
			segment(ConnectionState.NORMAL, 30_000, null)
		);

		// when
		var result = calculator.calculateSummary(segments, at(60_000L));

		// then
		assertThat(result.disconnectCount()).isZero();
		assertThat(result.lastDisconnectedAt()).isNull();
	}
}
