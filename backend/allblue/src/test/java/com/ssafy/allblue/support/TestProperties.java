package com.ssafy.allblue.support;

import java.time.Duration;

import com.ssafy.allblue.config.properties.MqttProperties;
import com.ssafy.allblue.config.properties.RobotProperties;
import com.ssafy.allblue.config.properties.StreamProperties;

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

	public static RobotProperties robot() {
		return new RobotProperties(
			new RobotProperties.State(
				Duration.ofDays(1),
				Duration.ofMinutes(10)
			)
		);
	}

	public static StreamProperties stream() {
		return new StreamProperties(
			Duration.ofMinutes(30),
			Duration.ofSeconds(3),
			Duration.ofSeconds(2),
			1000
		);
	}
}
