package com.ssafy.allblue.collection.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.BDDMockito.willThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.ssafy.allblue.collection.dto.request.CollectionExportRequest;
import com.ssafy.allblue.collection.service.CollectionExportService;
import com.ssafy.allblue.collection.service.CollectionService;
import com.ssafy.allblue.collection.service.CollectionStatsService;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.config.JacksonConfig;

/**
 * CSV 내보내기 응답(헤더, 비동기 스트리밍, 응답 전 검증 오류)을 확인한다.
 * CSV 내용은 {@code CollectionExportServiceTest}에서 확인하므로 서비스는 mock으로 둔다.
 */
@WebMvcTest(CollectionController.class)
@Import(JacksonConfig.class)
class CollectionControllerTest {

	@Autowired
	MockMvc mvc;

	@MockitoBean
	CollectionService service;

	@MockitoBean
	CollectionStatsService statsService;

	@MockitoBean
	CollectionExportService exportService;

	@DisplayName("CSV를 첨부 파일(UTF-8)로 비동기 스트리밍해 응답한다.")
	@Test
	void streamsCsvAsAttachment() throws Exception {
		// given
		given(exportService.exportFilename()).willReturn("collections-20261019-093500.csv");
		willAnswer(invocation -> {
			OutputStream out = invocation.getArgument(1);
			out.write("id\r\n1\r\n".getBytes(StandardCharsets.UTF_8));
			return null;
		}).given(exportService).writeCsv(any(CollectionExportRequest.class), any(OutputStream.class));

		// when
		var started = mvc.perform(get("/api/collections/export").param("species", "STARFISH"))
			.andExpect(request().asyncStarted())
			.andReturn();
		var response = mvc.perform(asyncDispatch(started)).andReturn().getResponse();

		// then
		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(response.getContentType()).isEqualTo("text/csv;charset=UTF-8");
		assertThat(response.getHeader(HttpHeaders.CONTENT_DISPOSITION))
			.contains("attachment")
			.contains("collections-20261019-093500.csv");
		assertThat(response.getContentAsString(StandardCharsets.UTF_8)).isEqualTo("id\r\n1\r\n");
	}

	@DisplayName("from이 to보다 늦으면 스트리밍을 시작하지 않고 ProblemDetail 400으로 응답한다.")
	@Test
	void rejectsReversedRangeBeforeStreaming() throws Exception {
		// given
		willThrow(new BusinessException(ErrorCode.INVALID_REQUEST, "from은 to보다 같거나 먼저여야 합니다."))
			.given(exportService).validateExport(any(CollectionExportRequest.class));

		// when
		var response = mvc.perform(get("/api/collections/export")
				.param("from", "2026-10-19T09:00:00.000+09:00")
				.param("to", "2026-10-18T09:00:00.000+09:00"))
			.andReturn().getResponse();

		// then
		assertThat(response.getStatus()).isEqualTo(400);
		assertThat(response.getContentType()).startsWith("application/problem+json");
		assertThat(response.getContentAsString(StandardCharsets.UTF_8)).contains("\"code\":\"INVALID_REQUEST\"");
	}

	@DisplayName("모르는 종이면 400으로 응답한다.")
	@Test
	void rejectsUnknownSpecies() throws Exception {
		// when
		var response = mvc.perform(get("/api/collections/export").param("species", "JELLYFISH"))
			.andReturn().getResponse();

		// then
		assertThat(response.getStatus()).isEqualTo(400);
	}
}
