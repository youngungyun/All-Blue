package com.ssafy.allblue.connection.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Component;

import com.ssafy.allblue.common.domain.ConnectionState;
import com.ssafy.allblue.connection.entity.ConnectionEvent;

@Component
public class ConnectionEventSegmentBuilder {

	/**
	 * 이벤트 목록과 6시간 직전 이벤트를 통해 세그먼트 리스트를 만든다.
	 */
	public List<ConnectionEventSegment> build(
		List<ConnectionEvent> eventList,
		Optional<ConnectionEvent> beforeEvent,
		Instant from
	) {
		var segmentList = new ArrayList<ConnectionEventSegment>();
		ConnectionState state =
			beforeEvent.map(ConnectionEvent::getState)
				.orElse(ConnectionState.UNKNOWN);
		Instant start = from;

		for (var event : eventList) {
			if (start.isBefore(event.getChangedAt())) {
				segmentList.add(new ConnectionEventSegment(
					state, start, event.getChangedAt()
				));
			}
			state = event.getState();
			start = event.getChangedAt();
		}
		// 현재 연결 상태
		segmentList.add(new ConnectionEventSegment(
			state, start, null
		));
		return segmentList;
	}
}
