package com.ssafy.allblue.config.properties;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@ConfigurationProperties(prefix = "app.s3")
@Validated
public record S3Properties(
	@NotBlank String bucket,
	@NotBlank String keyPrefix,
	@NotNull Duration presignedUrlTtl
) {
}
