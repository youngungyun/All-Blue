package com.ssafy.allblue.config;

import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.common.error.dto.ErrorResponse;

import io.swagger.v3.core.converter.ModelConverters;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.examples.Example;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.responses.ApiResponse;

@Configuration
public class OpenApiConfig {

	private static final String PROBLEM_JSON = "application/problem+json";

	@Bean
	public OpenApiCustomizer commonErrorResponse() {
		return openApi -> {
			ModelConverters.getInstance()
				.read(ErrorResponse.class)
				.forEach(openApi.getComponents()::addSchemas);

			openApi.getPaths().values().forEach(path ->
				path.readOperations().forEach(operation -> {
					addIfAbsent(operation, ErrorCode.INTERNAL_SERVER_ERROR);
					if (hasInput(operation)) {
						addIfAbsent(operation, ErrorCode.INVALID_REQUEST);
					}
				}));
		};
	}

	private static boolean hasInput(Operation operation) {
		return operation.getRequestBody() != null
			|| (operation.getParameters() != null && !operation.getParameters().isEmpty());
	}

	private static void addIfAbsent(Operation operation, ErrorCode errorCode) {
		var status = String.valueOf(errorCode.getStatus().value());
		if (operation.getResponses().containsKey(status)) {
			return;
		}
		var example = new Example().value(
			"{\"type\":\"about:blank\",\"title\":\"%s\",\"status\":%d,\"detail\":\"%s\",\"code\":\"%s\"}"
				.formatted(errorCode.getTitle(),
					errorCode.getStatus().value(),
					errorCode.getDetail(), errorCode.name())
		);

		var media = new MediaType()
			.schema(new Schema<>()
				.$ref("#/components/schemas/ErrorResponse"))
			.addExamples(errorCode.name(), example);
		operation.getResponses().addApiResponse(status, new ApiResponse()
			.description(errorCode.getTitle())
			.content(new Content().addMediaType(PROBLEM_JSON, media)));
	}
}
