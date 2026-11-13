package com.ssafy.allblue.config.properties;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;

class MqttPropertiesTest {

	static final ValidatorFactory VALIDATOR_FACTORY = Validation.buildDefaultValidatorFactory();

	@AfterAll
	static void closeValidatorFactory() {
		VALIDATOR_FACTORY.close();
	}

	static MqttProperties properties(Integer qos) {
		return new MqttProperties("tcp://localhost:1883", "test-client", "user", "pass",
			Duration.ofSeconds(30L), Duration.ofDays(1), qos,
			new MqttProperties.Connection(Duration.ofSeconds(3), Duration.ofSeconds(6), Duration.ofMillis(500)));
	}

	@DisplayName("MQTT가 허용하는 QoS 0, 1, 2는 통과한다.")
	@ParameterizedTest
	@ValueSource(ints = {0, 1, 2})
	void acceptsValidQos(int qos) {
		// when
		var violations = VALIDATOR_FACTORY.getValidator().validate(properties(qos));

		// then
		assertThat(violations).isEmpty();
	}

	@DisplayName("범위를 벗어난 QoS는 qos 필드의 검증 오류가 된다.")
	@ParameterizedTest
	@ValueSource(ints = {-1, 3})
	void rejectsOutOfRangeQos(int qos) {
		// when
		var violations = VALIDATOR_FACTORY.getValidator().validate(properties(qos));

		// then
		assertThat(violations).extracting(violation -> violation.getPropertyPath().toString())
			.containsExactly("qos");
	}

	@DisplayName("QoS가 없으면 qos 필드의 검증 오류가 된다.")
	@Test
	void rejectsMissingQos() {
		// when
		var violations = VALIDATOR_FACTORY.getValidator().validate(properties(null));

		// then
		assertThat(violations).extracting(violation -> violation.getPropertyPath().toString())
			.containsExactly("qos");
	}
}
