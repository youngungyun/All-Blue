package com.ssafy.allblue.connection.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.allblue.connection.dto.response.ConnectionSummaryResponse;
import com.ssafy.allblue.connection.dto.response.ConnectionTimelineResponse;
import com.ssafy.allblue.connection.dto.response.LatestConnectionResponse;
import com.ssafy.allblue.connection.service.ConnectionEventService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;

@Tag(name = "connection", description = "현재 연결 상태 확인")
@RestController
@RequestMapping("/api/connections")
@RequiredArgsConstructor
public class ConnectionEventController {

	private final ConnectionEventService service;

	@Deprecated
	@Operation(summary = "가장 최근의 로봇 연결 상태 확인")
	@GetMapping("/latest")
	public LatestConnectionResponse getCurrentConnection() {
		return service.getCurrentConnectionWithRobot();
	}

	@Operation(summary = "최근 24시간 내의 연결 상태 요약")
	@GetMapping("/summary")
	public ConnectionSummaryResponse summary() {
		return service.getConnectionSummary();
	}

	@Operation(summary = "최근 24시간 내의 연결 상태 타임라인 정보 응답")
	@GetMapping("/timeline")
	public ConnectionTimelineResponse timeline() {
		return service.getConnectionTimeline();
	}
}
