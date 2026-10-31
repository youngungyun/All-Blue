package com.ssafy.allblue.collection.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.allblue.collection.dto.request.CollectionPageRequest;
import com.ssafy.allblue.collection.dto.response.CollectionDetailResponse;
import com.ssafy.allblue.collection.dto.response.CollectionPageResponse;
import com.ssafy.allblue.collection.dto.response.CollectionSummaryResponse;
import com.ssafy.allblue.collection.service.CollectionService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "collection", description = "수거 기록 확인")
@RestController
@RequestMapping("/api/collections")
@RequiredArgsConstructor
public class CollectionController {

	private final CollectionService service;

	@Operation(summary = "정렬 및 페이지 조건에 맞는 수거 기록 페이지 응답한다.")
	@GetMapping
	public CollectionPageResponse getCollectionPage(
		@Valid @ModelAttribute CollectionPageRequest request
	) {
		return service.getCollectionPage(request);
	}

	@Operation(summary = "해당 수거 기록의 세부 정보를 응답한다.")
	@GetMapping("/{id}")
	public CollectionDetailResponse getCollectionDetail(@PathVariable(name = "id") Long collectionId) {
		return service.getDetail(collectionId);
	}

	@Operation(summary = "오늘과 이번 주의 수거 기록 요약을 응답한다.")
	@GetMapping("/summary")
	public CollectionSummaryResponse getCollectionSummary() {
		return service.getSummary();
	}
}
