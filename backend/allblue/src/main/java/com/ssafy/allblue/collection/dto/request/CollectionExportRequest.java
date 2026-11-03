package com.ssafy.allblue.collection.dto.request;

import java.time.Instant;

import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;

/**
 * CSV 내보내기를 위해 시간 범위 및 종, 정렬 방향을 선택한다.
 * 모든 조건은 선택이다.
 */
public record CollectionExportRequest(
	Instant from,
	Instant to,
	Species species,
	SortOrder order
) {
}
