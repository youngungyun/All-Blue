package com.ssafy.allblue.collection.dto.response;

import java.time.Instant;
import java.util.UUID;

import com.ssafy.allblue.common.domain.Species;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

@Builder
public record CollectionDetailResponse(
	Long id,
	UUID eventId,
	@Schema(description = "로봇이 수거를 시작한 시간")
	Instant collectedAt,
	@Schema(description = "서버가 수거 이벤트를 받은 시간")
	Instant receivedAt,
	Species species,
	@Schema(description = "로봇이 수심을 보내지 않았다면 null", nullable = true)
	Float depthM,
	@Schema(description = "전면 카메라 이미지 조회용 presigned URL, 아직 이미지가 저장되지 않았으면 null", nullable = true)
	String frontImageUrl,
	@Schema(description = "하단 카메라 이미지 조회용 presigned URL, 아직 이미지가 저장되지 않았으면 null", nullable = true)
	String bottomImageUrl
) {
}
