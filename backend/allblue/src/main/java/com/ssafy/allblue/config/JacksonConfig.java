package com.ssafy.allblue.config;

import java.time.Instant;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.ssafy.allblue.common.time.KstInstantSerializer;

import tools.jackson.databind.module.SimpleModule;

@Configuration
public class JacksonConfig {

	@Bean
	public JsonMapperBuilderCustomizer apiDateTimeCustomizer() {
		var module = new SimpleModule("api-date-time");
		module.addSerializer(Instant.class, new KstInstantSerializer());
		return builder -> builder.addModule(module);
	}
}
