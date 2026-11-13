package com.ssafy.allblue.robot.controller;

import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.ssafy.allblue.common.domain.Quaternion;
import com.ssafy.allblue.common.domain.RcCommand;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.config.JacksonConfig;
import com.ssafy.allblue.robot.dto.response.RobotStateResponse;
import com.ssafy.allblue.robot.service.RobotStateService;

/**
 * 가장 최근 로봇 상태 응답의 JSON 모양과, 상태가 없을 때의 404 ProblemDetail을 확인한다.
 */
@WebMvcTest(RobotStateController.class)
@Import(JacksonConfig.class)
class RobotStateControllerTest {

	@Autowired
	MockMvc mvc;

	@MockitoBean
	RobotStateService service;

	@Nested
	@DisplayName("GET /api/robots/latest")
	class GetLatest {

		@DisplayName("가장 최근 상태를 SSE state 이벤트와 같은 모양으로 응답한다.")
		@Test
		void respondsLatestState() throws Exception {
			// given
			given(service.getLatest()).willReturn(new RobotStateResponse.Sample(
				Instant.parse("2026-10-19T00:35:00Z"),
				2.35f,
				new Quaternion(1f, 0f, 0f, 0f),
				RcCommand.FORWARD
			));

			// when & then
			mvc.perform(get("/api/robots/latest"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.ts").value("2026-10-19T09:35:00.000+09:00"))
				.andExpect(jsonPath("$.depth_m").value(2.35))
				.andExpect(jsonPath("$.q.w").value(1.0))
				.andExpect(jsonPath("$.rc").value("forward"));
		}

		@DisplayName("저장된 상태가 없으면 NOT_FOUND ProblemDetail 404로 응답한다.")
		@Test
		void respondsNotFoundWhenEmpty() throws Exception {
			// given
			given(service.getLatest()).willThrow(new BusinessException(ErrorCode.NOT_FOUND, "저장된 로봇 상태가 없습니다."));

			// when & then
			mvc.perform(get("/api/robots/latest"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("NOT_FOUND"));
		}
	}
}
