package com.ssafy.allblue.stream;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class StreamEventNames {

	public static final String STATE = "state";

	public static final String CONNECTION = "connection";

	public static final String COLLECTION = "collection";

	public static final String HEARTBEAT = "heartbeat";

	public static final String PING = "ping";
}
