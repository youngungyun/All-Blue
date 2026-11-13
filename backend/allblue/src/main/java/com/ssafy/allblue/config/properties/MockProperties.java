package com.ssafy.allblue.config.properties;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotNull;

/**
 * 시연용 목 데이터 생성 설정
 */
@ConfigurationProperties(prefix = "app.mock")
@Validated
public record MockProperties(
	@NotNull Duration maxDuration
) {
}
