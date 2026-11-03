package com.ssafy.allblue.support.container;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.test.context.DynamicPropertyRegistrar;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.images.builder.Transferable;

/**
 * 테스트용 Mosquitto 컨테이너입니다. MQTT가 필요한 테스트에서만 {@code @Import}합니다.
 * 테스트에서는 인증 없이 접속되는 최소 설정을 쓰고, 접속 주소를 {@code app.mqtt.broker-url}에 넣습니다.
 */
@TestConfiguration(proxyBeanMethods = false)
public class MosquittoContainerConfig {

	private static final int MQTT_PORT = 1883;

	private static final String CONFIG = """
		listener 1883
		allow_anonymous true
		""";

	@Bean
	GenericContainer<?> mosquitto() {
		return new GenericContainer<>("eclipse-mosquitto:2")
			.withExposedPorts(MQTT_PORT)
			.withCopyToContainer(Transferable.of(CONFIG), "/mosquitto/config/mosquitto.conf");
	}

	@Bean
	DynamicPropertyRegistrar mqttProperties(GenericContainer<?> mosquitto) {
		return registry -> registry.add("app.mqtt.broker-url",
			() -> "tcp://" + mosquitto.getHost() + ":" + mosquitto.getMappedPort(MQTT_PORT));
	}

}
