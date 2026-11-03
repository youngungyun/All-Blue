package com.ssafy.allblue.stream.controller;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.ssafy.allblue.stream.service.StreamService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

@Tag(name = "stream", description = "실시간 이벤트")
@RestController
@RequestMapping("/api/stream")
@RequiredArgsConstructor
public class StreamController {

	private final StreamService service;

	@Operation(summary = "로봇 상태, 연결 상태, 수거 기록, ping 이벤트를 SSE로 보낸다.")
	@GetMapping(produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	public SseEmitter connect(HttpServletResponse response) {
		response.setHeader("X-Accel-Buffering", "no");
		return service.connect();
	}
}
