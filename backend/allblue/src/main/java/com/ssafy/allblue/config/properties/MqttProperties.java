package com.ssafy.allblue.config.properties;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@ConfigurationProperties(prefix = "app.mqtt")
@Validated
public record MqttProperties(
	@NotBlank String brokerUrl,
	@NotBlank String clientId,
	@NotBlank String username,
	@NotBlank String password,
	@NotNull Duration keepAlive,
	@NotNull Duration sessionExpiryInterval,
	@NotNull @Min(0) @Max(2) Integer qos,
	@NotNull Connection connection
) {

	@Override
	public String toString() {
		return "MqttProperties[brokerUrl=%s, clientId=%s, username=%s, password=****]"
			.formatted(brokerUrl, clientId, username);
	}

	public record Connection(
		@NotNull Duration delayedThreshold,
		@NotNull Duration disconnectedThreshold,
		@NotNull Duration checkInterval
	) {

	}
}
