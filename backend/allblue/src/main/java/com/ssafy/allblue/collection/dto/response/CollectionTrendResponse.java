package com.ssafy.allblue.collection.dto.response;

import java.time.LocalDate;
import java.util.List;

import com.ssafy.allblue.common.domain.Range;

public record CollectionTrendResponse(
	Range range,
	List<Day> days
) {

	public record Day(
		LocalDate date,
		Long starfish,
		Long seaUrchin,
		Long total
	) {
	}
}
