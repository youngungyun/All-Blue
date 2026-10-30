package com.ssafy.allblue.support;

import java.time.Duration;

import com.ssafy.allblue.config.properties.MqttProperties;

public final class TestProperties {

	public static MqttProperties mqtt() {
		return new MqttProperties(
			"tcp://localhost:1883",
			"test-client",
			"all-blue",
			"all-blue",
			Duration.ofSeconds(30),
			Duration.ofDays(1),
			1,
			new MqttProperties.Connection(
				Duration.ofSeconds(3L),
				Duration.ofSeconds(6L),
				Duration.ofMillis(500L)
			)
		);
	}
}
