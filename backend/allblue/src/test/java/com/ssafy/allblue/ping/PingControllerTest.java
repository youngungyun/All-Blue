package com.ssafy.allblue.ping;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.ssafy.allblue.ping.dto.PingResponse;

class PingControllerTest {

	private static final ZoneId KST = ZoneId.of("Asia/Seoul");

	@Test
	@DisplayName("서버 시각을 KST 오프셋과 밀리초가 붙은 ISO 8601 문자열로 돌려준다")
	void returnsServerTimeInKst() {
		// given
		Clock clock = Clock.fixed(Instant.parse("2026-10-19T00:35:00Z"), KST);
		PingController controller = new PingController(clock);

		// when
		PingResponse response = controller.ping();

		// then
		assertThat(response.status()).isEqualTo("ok");
		assertThat(response.serverTime()).isEqualTo("2026-10-19T09:35:00.000+09:00");
	}

	@Test
	@DisplayName("KST 자정 직전의 UTC 시각도 KST 날짜로 바꿔서 돌려준다")
	void convertsUtcToKstDateAcrossMidnight() {
		// given
		Clock clock = Clock.fixed(Instant.parse("2026-10-18T15:00:00Z"), KST);
		PingController controller = new PingController(clock);

		// when
		PingResponse response = controller.ping();

		// then
		assertThat(response.serverTime()).isEqualTo("2026-10-19T00:00:00.000+09:00");
	}

	@Test
	@DisplayName("GET /api/ping은 status와 snake_case 필드 server_time을 JSON으로 응답한다")
	void respondsWithSnakeCaseJson() throws Exception {
		// given
		Clock clock = Clock.fixed(Instant.parse("2026-10-19T00:35:00Z"), KST);
		MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new PingController(clock)).build();

		// when & then
		mockMvc.perform(get("/api/ping"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("ok"))
			.andExpect(jsonPath("$.server_time").value("2026-10-19T09:35:00.000+09:00"));
	}
}
