package com.ssafy.allblue.infra.mqtt;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class MqttTopics {

	public static final String TOPIC_HEARTBEAT = "robot/heartbeat";

	public static final String TOPIC_STATE = "robot/state";

	public static final String TOPIC_COLLECTION = "robot/collection";
}
