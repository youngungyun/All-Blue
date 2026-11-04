package com.ssafy.allblue.connection.service;

import java.time.Instant;
import java.util.List;
import java.util.stream.LongStream;
import java.util.stream.Stream;

import org.springframework.stereotype.Component;

import com.ssafy.allblue.common.domain.ConnectionState;

import lombok.Builder;

@Component
public class ConnectionSummaryCalculator {

	/**
	 * 연결 상태 요약을 계산한다.
	 */
	public SummaryResult calculateSummary(
		List<ConnectionEventSegment> segmentList, Instant now
	) {
		var disconnected = segmentList.stream()
			.filter(s -> s.state() == ConnectionState.DISCONNECTED)
			.toList();
		var allTimeMs = durationMs(
			segmentList.stream().filter(s -> s.state() != ConnectionState.UNKNOWN),
			now).sum();
		var normalTimeMs = durationMs(
			segmentList.stream()
				.filter(s -> s.state() == ConnectionState.NORMAL || s.state() == ConnectionState.DELAYED),
			now).sum();
		// 전체가 UNKNOWN이면 null
		Double uptimeRatio = allTimeMs == 0L ? null : ((1.0 * normalTimeMs) / (1.0 * allTimeMs));

		Integer disconnectCount = disconnected.size();

		Long averageDisconnected = Math.round(durationMs(disconnected.stream(), now)
			.average().orElse(0L));

		Long maxDisconnected = durationMs(disconnected.stream(), now)
			.max().orElse(0L);

		// 데이터가 0건이면 null
		Instant lastDisconnectedAt = disconnected.isEmpty()
			? null
			: disconnected.getLast().start();

		boolean isDisconnectingNow = !disconnected.isEmpty()
			&& disconnected.getLast().ongoing();

		return SummaryResult.builder()
			.uptimeRatio(uptimeRatio)
			.disconnectCount(disconnectCount)
			.averageDisconnected(averageDisconnected)
			.maxDisconnected(maxDisconnected)
			.lastDisconnectedAt(lastDisconnectedAt)
			.isDisconnectingNow(isDisconnectingNow)
			.build();
	}

	private static LongStream durationMs(Stream<ConnectionEventSegment> stream, Instant now) {
		return stream.mapToLong(s -> s.duration(now).toMillis());
	}

	/**
	 * 요약 계산 결과 응답용 DTO
	 */
	@Builder
	public record SummaryResult(
		Double uptimeRatio,
		int disconnectCount,
		long averageDisconnected,
		long maxDisconnected,
		Instant lastDisconnectedAt,
		boolean isDisconnectingNow
	) {
	}
}
