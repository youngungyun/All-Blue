package com.ssafy.allblue.robot.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.allblue.robot.dto.response.RobotStateResponse;
import com.ssafy.allblue.robot.service.RobotStateService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;

@Tag(name = "robot", description = "로봇 상태 확인")
@RestController
@RequestMapping("/api/robots")
@RequiredArgsConstructor
public class RobotStateController {

	private final RobotStateService service;

	@Operation(summary = "가장 최근에 저장된 로봇 상태를 응답한다. 저장된 상태가 없으면 404로 응답한다.")
	@GetMapping("/latest")
	public RobotStateResponse.Sample getLatest() {
		return service.getLatest();
	}

	@Operation(summary = "최근 1시간의 로봇 상태를 시간 오름차순으로 응답한다.")
	@GetMapping("/replay")
	public RobotStateResponse getReplay() {
		return service.getReplay();
	}
}
