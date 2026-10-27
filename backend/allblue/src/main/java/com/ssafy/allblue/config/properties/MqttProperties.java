package com.ssafy.allblue.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotBlank;

@ConfigurationProperties(prefix = "app.mqtt")
@Validated
public record MqttProperties(
	@NotBlank String brokerUrl,
	@NotBlank String clientId,
	@NotBlank String username,
	@NotBlank String password
) {

	@Override
	public String toString() {
		return "MqttProperties[brokerUrl=%s, clientId=%s, username=%s, password=****]"
			.formatted(brokerUrl, clientId, username);
	}
}
