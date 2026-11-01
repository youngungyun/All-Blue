package com.ssafy.allblue.stream.scheduler;

import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.times;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.stream.service.StreamService;

@ExtendWith(MockitoExtension.class)
class StreamPingSchedulerTest {

	@Mock
	StreamService service;

	@InjectMocks
	StreamPingScheduler scheduler;

	@DisplayName("실행될 때마다 서비스에 ping 전송을 요청한다.")
	@Test
	void delegatesToServiceOnEachRun() {
		// when
		scheduler.ping();
		scheduler.ping();

		// then
		then(service).should(times(2)).ping();
	}
}
