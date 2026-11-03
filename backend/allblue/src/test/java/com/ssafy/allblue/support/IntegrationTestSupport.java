package com.ssafy.allblue.support;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import com.ssafy.allblue.support.container.PostgresContainerConfig;

/**
 * 통합 테스트의 공통 기반 클래스입니다.
 * 컨텍스트 전체를 띄우고 PostgreSQL 컨테이너를 연결합니다.
 * Mosquitto처럼 더 필요한 컨테이너는 하위 클래스에 {@code @Import}로 추가합니다.
 */
@SpringBootTest
@Import(PostgresContainerConfig.class)
public abstract class IntegrationTestSupport {

}
