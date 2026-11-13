package com.ssafy.allblue.config.properties;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

@ConfigurationProperties(prefix = "app.stream")
@Validated
public record StreamProperties(
	@NotNull Duration timeout,
	@NotNull Duration reconnectTime,
	@NotNull Duration pingInterval,
	@NotNull @Positive Integer queueCapacity
) {
}
