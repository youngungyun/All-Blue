package com.ssafy.allblue.ping;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.allblue.ping.dto.PingResponse;

import lombok.RequiredArgsConstructor;

/**
 * 서버가 응답하는지 확인하는 엔드포인트입니다. 배포 후 nginx를 거쳐 백엔드까지 닿는지 확인할 때 씁니다.
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class PingController {

	private static final DateTimeFormatter SERVER_TIME_FORMAT =
		DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSSXXX");

	private final Clock clock;

	@GetMapping("/ping")
	public PingResponse ping() {
		return new PingResponse("ok", OffsetDateTime.now(clock).format(SERVER_TIME_FORMAT));
	}
}
