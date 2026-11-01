package com.ssafy.allblue.stream.listener;

import static org.mockito.BDDMockito.then;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.collection.event.CollectionSavedEvent;
import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.connection.entity.ConnectionEvent;
import com.ssafy.allblue.connection.event.ConnectionStateChangedEvent;
import com.ssafy.allblue.robot.event.RobotStateSavedEvent;
import com.ssafy.allblue.stream.StreamEventNames;
import com.ssafy.allblue.stream.dto.CollectionEventData;
import com.ssafy.allblue.stream.dto.ConnectionEventData;
import com.ssafy.allblue.stream.dto.StateEventData;
import com.ssafy.allblue.stream.service.StreamService;

@ExtendWith(MockitoExtension.class)
class StreamEventListenerTest {

	static final Instant NOW = Instant.parse("2026-10-19T00:35:00Z");

	@Mock
	StreamService service;

	@InjectMocks
	StreamEventListener listener;

	@DisplayName("로봇 상태가 저장되면 같은 값으로 state 이벤트를 보낸다.")
	@Test
	void broadcastsState() {
		// given
		var quaternion = new Quaternion(0.9987f, 0.0123f, -0.0241f, 0.0432f);

		// when
		listener.onRobotStateSaved(new RobotStateSavedEvent(NOW, 2.35f, quaternion, RcCommand.FORWARD));

		// then
		then(service).should().broadcast(StreamEventNames.STATE,
			new StateEventData(NOW, 2.35f, quaternion, RcCommand.FORWARD));
	}

	@DisplayName("센서 값이 없는 로봇 상태도 null 그대로 state 이벤트를 보낸다.")
	@Test
	void broadcastsStateWithNullSensorValues() {
		// when
		listener.onRobotStateSaved(new RobotStateSavedEvent(NOW, null, null, RcCommand.NO_SIGNAL));

		// then
		then(service).should().broadcast(StreamEventNames.STATE,
			new StateEventData(NOW, null, null, RcCommand.NO_SIGNAL));
	}

	@DisplayName("연결 상태가 바뀌면 상태를 소문자로 바꿔 connection 이벤트를 보낸다.")
	@ParameterizedTest
	@CsvSource({
		"NORMAL, normal",
		"DELAYED, delayed",
		"DISCONNECTED, disconnected",
		"UNKNOWN, unknown"
	})
	void broadcastsConnectionInLowerCase(ConnectionEvent.State state, String expected) {
		// when
		listener.onConnectionStateChanged(new ConnectionStateChangedEvent(state, NOW));

		// then
		then(service).should().broadcast(StreamEventNames.CONNECTION,
			new ConnectionEventData(expected, NOW));
	}

	@DisplayName("수거 기록이 저장되면 종을 소문자로 바꿔 collection 이벤트를 보낸다.")
	@ParameterizedTest
	@CsvSource({
		"STARFISH, starfish",
		"SEA_URCHIN, sea_urchin"
	})
	void broadcastsCollectionInLowerCase(Species species, String expected) {
		// given
		var eventId = UUID.fromString("b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d");

		// when
		listener.onCollectionSaved(new CollectionSavedEvent(1523L, eventId, NOW, species, 2.35f));

		// then
		then(service).should().broadcast(StreamEventNames.COLLECTION,
			new CollectionEventData(1523L, eventId, NOW, expected, 2.35f));
	}
}
