package com.ssafy.allblue.collection.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.allblue.collection.dto.request.CollectionPageRequest;
import com.ssafy.allblue.collection.dto.response.CollectionPageResponse;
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

	@Operation(summary = "정렬 및 페이지 조건에 맞는 수거 기록 페이지 응답")
	@GetMapping
	public CollectionPageResponse getCollectionPage(
		@Valid @ModelAttribute CollectionPageRequest request
	) {
		return service.getCollectionPage(request);
	}
}
