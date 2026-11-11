package com.ssafy.allblue.stream.listener;

import java.util.Locale;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import com.ssafy.allblue.collection.event.CollectionSavedEvent;
import com.ssafy.allblue.connection.event.ConnectionStateChangedEvent;
import com.ssafy.allblue.connection.event.HeartbeatReceivedEvent;
import com.ssafy.allblue.robot.event.RobotStateSavedEvent;
import com.ssafy.allblue.stream.StreamEventNames;
import com.ssafy.allblue.stream.dto.CollectionEventData;
import com.ssafy.allblue.stream.dto.ConnectionEventData;
import com.ssafy.allblue.stream.dto.HeartbeatEventData;
import com.ssafy.allblue.stream.dto.StateEventData;
import com.ssafy.allblue.stream.service.StreamService;

import lombok.RequiredArgsConstructor;

@Component
@RequiredArgsConstructor
public class StreamEventListener {

	private final StreamService service;

	@TransactionalEventListener(fallbackExecution = true)
	public void onRobotStateSaved(RobotStateSavedEvent event) {
		service.broadcast(StreamEventNames.STATE,
			new StateEventData(event.measuredAt(), event.depthM(), event.quaternion(), event.rc()));
	}

	@TransactionalEventListener(fallbackExecution = true)
	public void onConnectionStateChanged(ConnectionStateChangedEvent event) {
		service.broadcast(StreamEventNames.CONNECTION,
			new ConnectionEventData(toCode(event.state()), event.changedAt()));
	}

	@TransactionalEventListener(fallbackExecution = true)
	public void onCollectionSaved(CollectionSavedEvent event) {
		service.broadcast(StreamEventNames.COLLECTION,
			new CollectionEventData(event.id(), event.eventId(), event.collectedAt(),
				toCode(event.species()), event.depthM()));
	}

	@TransactionalEventListener(fallbackExecution = true)
	public void onHeartbeatReceived(HeartbeatReceivedEvent event) {
		service.broadcast(StreamEventNames.HEARTBEAT, new HeartbeatEventData(event.receivedAt()));
	}

	private static String toCode(Enum<?> value) {
		return value.name().toLowerCase(Locale.ROOT);
	}
}
