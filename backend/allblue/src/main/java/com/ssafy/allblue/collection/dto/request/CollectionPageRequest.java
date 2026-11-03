package com.ssafy.allblue.collection.dto.request;

import java.time.Instant;

import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CollectionPageRequest(

	Instant from,
	Instant to,
	Species species,
	@Schema(description = "조건 방향 컬럼, 'ASC' 또는 'DESC'를 가진다. 기본 DESC")
	SortOrder order,
	@Schema(description = "커서 기반 페이징을 위한 커서, 첫 페이지 요청이면 null")
	String cursor,
	@NotNull @Min(1) @Max(100)
	Integer limit
) {
}
