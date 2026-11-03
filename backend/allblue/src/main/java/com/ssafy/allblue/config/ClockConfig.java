package com.ssafy.allblue.config;

import java.time.Clock;
import java.time.ZoneId;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 현재 시각을 주입받아 쓰기 위한 {@link Clock}입니다. API 응답 시각이 KST 오프셋이므로 서울 기준으로 둡니다.
 * 테스트에서는 고정된 Clock을 넘겨 시각에 의존하는 로직을 검증합니다.
 */
@Configuration
public class ClockConfig {

	@Bean
	public Clock clock() {
		return Clock.system(ZoneId.of("Asia/Seoul"));
	}
}
