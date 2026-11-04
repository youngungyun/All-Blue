package com.ssafy.allblue.collection.controller;

import java.nio.charset.StandardCharsets;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import com.ssafy.allblue.collection.dto.request.CollectionExportRequest;
import com.ssafy.allblue.collection.dto.request.CollectionPageRequest;
import com.ssafy.allblue.collection.dto.response.CollectionDetailResponse;
import com.ssafy.allblue.collection.dto.response.CollectionHeatmapResponse;
import com.ssafy.allblue.collection.dto.response.CollectionPageResponse;
import com.ssafy.allblue.collection.dto.response.CollectionSummaryResponse;
import com.ssafy.allblue.collection.dto.response.CollectionTrendResponse;
import com.ssafy.allblue.collection.service.CollectionExportService;
import com.ssafy.allblue.collection.service.CollectionService;
import com.ssafy.allblue.collection.service.CollectionStatsService;
import com.ssafy.allblue.common.domain.Range;
import com.ssafy.allblue.common.domain.Species;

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
	private final CollectionStatsService statsService;
	private final CollectionExportService exportService;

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

	@Operation(summary = "조건에 맞는 수거 기록을 CSV 파일로 응답한다.")
	@GetMapping(value = "/export", produces = "text/csv")
	public ResponseEntity<StreamingResponseBody> exportCollections(
		@Valid @ModelAttribute CollectionExportRequest request
	) {
		// 응답 전 검증
		exportService.validateExport(request);
		var filename = exportService.exportFilename();
		return ResponseEntity.ok()
			.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
			.header(HttpHeaders.CONTENT_DISPOSITION,
				ContentDisposition.attachment().filename(filename,
						StandardCharsets.UTF_8)
					.build().toString())
			.body(out -> exportService.writeCsv(request, out));
	}

	@Operation(summary = "오늘과 이번 주의 수거 기록 요약을 응답한다.")
	@GetMapping("/summary")
	public CollectionSummaryResponse getCollectionSummary() {
		return statsService.getSummary();
	}

	@Operation(summary = "수거 추이 그래프용 데이터 조회")
	@GetMapping("/trend")
	public CollectionTrendResponse getCollectionTrend(@RequestParam Range range) {
		return statsService.getCollectionTrend(range);
	}

	@Operation(summary = "수거 히트맵용 데이터 조회")
	@GetMapping("/heatmap")
	public CollectionHeatmapResponse getCollectionHeatmap(
		@RequestParam Range range,
		@RequestParam(required = false) Species species) {
		return statsService.getCollectionHeatmap(range, species);
	}
}
