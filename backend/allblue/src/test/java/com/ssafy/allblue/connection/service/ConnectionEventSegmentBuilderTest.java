package com.ssafy.allblue.connection.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.connection.entity.ConnectionEvent.State;

class ConnectionEventSegmentBuilderTest {

	static final Instant FROM = Instant.parse("2026-10-10T09:00:00.000Z");

	ConnectionEventSegmentBuilder builder = new ConnectionEventSegmentBuilder();

	@DisplayName("이벤트와 직전 이벤트가 모두 없으면 from부터 진행 중인 UNKNOWN 구간 하나를 만든다.")
	@Test
	void buildsUnknownSegmentWhenNoEventsAndNoBefore() {
		// when
		var segments = builder.build(List.of(), Optional.empty(), FROM);

		// then
		assertThat(segments).containsExactly(
			new ConnectionEventSegment(State.UNKNOWN, FROM, null));
	}

	@DisplayName("이벤트는 없고 직전 이벤트만 있으면 그 상태로 from부터 진행 중인 구간 하나를 만든다.")
	@Test
	void buildsSegmentWithBeforeStateWhenNoEvents() {
		// given
		var before = ConnectionEvent.of(FROM.minusSeconds(3600), State.NORMAL);

		// when
		var segments = builder.build(List.of(), Optional.of(before), FROM);

		// then
		assertThat(segments).containsExactly(
			new ConnectionEventSegment(State.NORMAL, FROM, null));
	}

	@DisplayName("이벤트 시각을 경계로 구간이 나뉘고 마지막 구간만 end가 null이다.")
	@Test
	void splitsSegmentsAtEachEvent() {
		// given
		var before = ConnectionEvent.of(FROM.minusSeconds(60), State.DISCONNECTED);
		var events = List.of(
			ConnectionEvent.of(FROM.plusSeconds(10), State.NORMAL),
			ConnectionEvent.of(FROM.plusSeconds(20), State.DELAYED),
			ConnectionEvent.of(FROM.plusSeconds(30), State.DISCONNECTED)
		);

		// when
		var segments = builder.build(events, Optional.of(before), FROM);

		// then
		assertThat(segments).containsExactly(
			new ConnectionEventSegment(State.DISCONNECTED, FROM, FROM.plusSeconds(10)),
			new ConnectionEventSegment(State.NORMAL, FROM.plusSeconds(10), FROM.plusSeconds(20)),
			new ConnectionEventSegment(State.DELAYED, FROM.plusSeconds(20), FROM.plusSeconds(30)),
			new ConnectionEventSegment(State.DISCONNECTED, FROM.plusSeconds(30), null)
		);
	}

	@DisplayName("직전 이벤트가 없고 첫 이벤트가 from보다 뒤면 앞부분을 UNKNOWN으로 채운다.")
	@Test
	void fillsLeadingGapWithUnknownWhenNoBefore() {
		// given
		var events = List.of(
			ConnectionEvent.of(FROM.plusSeconds(10), State.NORMAL));

		// when
		var segments = builder.build(events, Optional.empty(), FROM);

		// then
		assertThat(segments).containsExactly(
			new ConnectionEventSegment(State.UNKNOWN, FROM, FROM.plusSeconds(10)),
			new ConnectionEventSegment(State.NORMAL, FROM.plusSeconds(10), null)
		);
	}

	@DisplayName("첫 이벤트가 정확히 from에 있으면 길이 0인 앞 구간을 만들지 않는다.")
	@Test
	void skipsZeroLengthSegmentWhenFirstEventIsAtFrom() {
		// given
		var before = ConnectionEvent.of(FROM.minusSeconds(60), State.DISCONNECTED);
		var events = List.of(ConnectionEvent.of(FROM, State.NORMAL));

		// when
		var segments = builder.build(events, Optional.of(before), FROM);

		// then
		assertThat(segments).containsExactly(
			new ConnectionEventSegment(State.NORMAL, FROM, null));
	}

	@DisplayName("같은 시각의 이벤트가 연달아 오면 길이 0인 구간을 만들지 않고 마지막 이벤트의 상태가 남는다.")
	@Test
	void keepsLastStateWhenEventsShareSameTime() {
		// given
		var events = List.of(
			ConnectionEvent.of(FROM.plusSeconds(10), State.DELAYED),
			ConnectionEvent.of(FROM.plusSeconds(10), State.NORMAL)
		);

		// when
		var segments = builder.build(events, Optional.empty(), FROM);

		// then
		assertThat(segments).containsExactly(
			new ConnectionEventSegment(State.UNKNOWN, FROM, FROM.plusSeconds(10)),
			new ConnectionEventSegment(State.NORMAL, FROM.plusSeconds(10), null)
		);
	}

	@DisplayName("구간은 끊김 없이 이어진다. 앞 구간의 end가 다음 구간의 start이다.")
	@Test
	void segmentsAreContiguous() {
		// given
		var events = List.of(
			ConnectionEvent.of(FROM.plusSeconds(5), State.DELAYED),
			ConnectionEvent.of(FROM.plusSeconds(9), State.DISCONNECTED),
			ConnectionEvent.of(FROM.plusSeconds(15), State.NORMAL)
		);

		// when
		var segments = builder.build(events, Optional.empty(), FROM);

		// then
		assertThat(segments.getFirst().start()).isEqualTo(FROM);
		for (int i = 0; i < segments.size() - 1; i++) {
			assertThat(segments.get(i).end()).isEqualTo(segments.get(i + 1).start());
		}
		assertThat(segments.getLast().ongoing()).isTrue();
	}
}
