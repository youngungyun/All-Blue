package com.ssafy.allblue.mock.controller;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.allblue.mock.dto.request.MockSimulationStartRequest;
import com.ssafy.allblue.mock.dto.response.MockSimulationResponse;
import com.ssafy.allblue.mock.service.MockSimulator;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * 시연용 목 데이터 생성. 시연 중 바로 쓸 수 있도록 인증 없이 연다.
 */
@Tag(name = "mock", description = "시연용 목 데이터 생성")
@RestController
@RequestMapping("/api/admin/mock/simulation")
@RequiredArgsConstructor
public class MockSimulationController {

	private final MockSimulator simulator;

	@Operation(summary = "목 데이터 생성 상태를 조회한다.")
	@GetMapping
	public MockSimulationResponse status() {
		return simulator.status();
	}

	@Operation(summary = "목 데이터 생성을 시작한다. 이미 실행 중이면 새 간격으로 다시 시작한다.")
	@PostMapping
	public MockSimulationResponse start(@Valid @RequestBody MockSimulationStartRequest request) {
		return simulator.start(request.collectionInterval());
	}

	@Operation(summary = "목 데이터 생성을 멈춘다. 실행 중이 아니어도 성공한다.")
	@DeleteMapping
	public MockSimulationResponse stop() {
		return simulator.stop();
	}
}
