package com.ssafy.allblue.mock.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.ssafy.allblue.config.JacksonConfig;
import com.ssafy.allblue.mock.dto.response.MockSimulationResponse;
import com.ssafy.allblue.mock.service.MockCollectionInterval;
import com.ssafy.allblue.mock.service.MockSimulator;

/**
 * 요청 본문 변환, 응답 형식, 검증 오류 응답을 확인한다.
 */
@WebMvcTest(MockSimulationController.class)
@Import(JacksonConfig.class)
class MockSimulationControllerTest {

	// 2026-10-19 09:35:00 KST
	static final Instant NOW = Instant.parse("2026-10-19T00:35:00Z");

	@Autowired
	MockMvc mvc;

	@MockitoBean
	MockSimulator simulator;

	static MockSimulationResponse running() {
		return new MockSimulationResponse(true, MockCollectionInterval.FAST, NOW, NOW.plusSeconds(1800),
			new MockSimulationResponse.Counts(3, 6, 1));
	}



	@DisplayName("상태를 snake_case, KST 시각, 소문자 간격으로 응답한다.")
	@Test
	void returnsStatus() throws Exception {
		// given
		given(simulator.status()).willReturn(running());

		// when
		var response = mvc.perform(get("/api/admin/mock/simulation"))
			.andReturn().getResponse();

		// then
		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(response.getContentAsString(StandardCharsets.UTF_8)).isEqualTo("""
			{"running":true,"collection_interval":"fast","started_at":"2026-10-19T09:35:00.000+09:00",\
			"ends_at":"2026-10-19T10:05:00.000+09:00","counts":{"heartbeat":3,"state":6,"collection":1}}""");
	}

	@DisplayName("소문자 간격으로 시작을 요청하면 그 간격으로 시작한다.")
	@Test
	void startsWithInterval() throws Exception {
		// given
		given(simulator.start(MockCollectionInterval.SLOW)).willReturn(running());

		// when
		var response = mvc.perform(post("/api/admin/mock/simulation")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"collection_interval\":\"slow\"}"))
			.andReturn().getResponse();

		// then
		assertThat(response.getStatus()).isEqualTo(200);
		then(simulator).should().start(MockCollectionInterval.SLOW);
	}

	@DisplayName("간격이 없거나 모르는 값이면 400으로 응답한다.")
	@Test
	void rejectsInvalidInterval() throws Exception {
		// when
		var missing = mvc.perform(post("/api/admin/mock/simulation")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{}"))
			.andReturn().getResponse();
		var unknown = mvc.perform(post("/api/admin/mock/simulation")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"collection_interval\":\"very_fast\"}"))
			.andReturn().getResponse();

		// then
		assertThat(missing.getStatus()).isEqualTo(400);
		assertThat(unknown.getStatus()).isEqualTo(400);
		then(simulator).should(never()).start(ArgumentMatchers.any());
	}


	@DisplayName("정지를 요청하면 멈춘 상태를 응답한다.")
	@Test
	void stops() throws Exception {
		// given
		given(simulator.stop()).willReturn(MockSimulationResponse.stopped());

		// when
		var response = mvc.perform(delete("/api/admin/mock/simulation"))
			.andReturn().getResponse();

		// then
		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(response.getContentAsString(StandardCharsets.UTF_8)).startsWith("{\"running\":false");
	}
}
