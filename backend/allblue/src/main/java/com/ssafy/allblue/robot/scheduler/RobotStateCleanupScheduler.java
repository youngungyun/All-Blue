package com.ssafy.allblue.robot.scheduler;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.robot.service.RobotStateService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * 보관 기간이 지난 로봇 상태를 주기적으로 지운다.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RobotStateCleanupScheduler {

	private final RobotStateService service;

	/**
	 * 예외가 나도 재시도하지 않고 다음 주기에 지운다.
	 */
	@Scheduled(fixedDelayString = "${app.robot.state.cleanup-interval}")
	public void cleanup() {
		try {
			service.deleteExpired();
		} catch (RuntimeException e) {
			log.atError()
				.setCause(e)
				.log("Robot State Cleanup Failed");
		}
	}
}
