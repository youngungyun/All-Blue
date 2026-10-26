package com.ssafy.allblue.support.container;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * 테스트용 PostgreSQL 컨테이너입니다. 로컬 docker-compose.yaml과 같은 이미지를 씁니다.
 * {@code @ServiceConnection}이 접속 정보를 {@code spring.datasource.*}에 연결합니다.
 */
@TestConfiguration(proxyBeanMethods = false)
public class PostgresContainerConfig {

	@Bean
	@ServiceConnection
	PostgreSQLContainer postgres() {
		return new PostgreSQLContainer("postgres:18");
	}

}
