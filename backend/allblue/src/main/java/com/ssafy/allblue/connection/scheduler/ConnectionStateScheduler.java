package com.ssafy.allblue.connection.scheduler;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.connection.service.ConnectionEventService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * 주기적으로 로봇 연결 상태를 판정한다.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ConnectionStateScheduler {

	private final ConnectionEventService service;

	/**
	 * 예외가 나도 다음 주기에 같은 판정을 다시 시도한다.
	 * 저장에 실패하면 서비스가 현재 상태를 갱신하지 않기 때문이다.
	 */
	@Scheduled(fixedDelayString = "${app.mqtt.connection.check-interval}")
	public void check() {
		try {
			service.evaluateState();
		} catch (RuntimeException e) {
			log.atError().setCause(e).log("Connection State Evaluation Failed");
		}
	}
}
