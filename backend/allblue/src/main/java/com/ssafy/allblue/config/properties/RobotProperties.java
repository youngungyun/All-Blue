package com.ssafy.allblue.config.properties;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

@ConfigurationProperties(prefix = "app.robot")
@Validated
public record RobotProperties(
	@NotNull @Valid State state
) {
	public record State(
		@NotNull Duration retention,
		@NotNull Duration cleanupInterval
	) {

	}
}
