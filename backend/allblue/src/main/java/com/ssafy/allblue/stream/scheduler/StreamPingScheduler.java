package com.ssafy.allblue.stream.scheduler;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.stream.service.StreamService;

import lombok.RequiredArgsConstructor;

@Component
@RequiredArgsConstructor
public class StreamPingScheduler {

	private final StreamService service;

	@Scheduled(fixedRateString = "${app.stream.ping-interval}")
	public void ping() {
		service.ping();
	}
}
