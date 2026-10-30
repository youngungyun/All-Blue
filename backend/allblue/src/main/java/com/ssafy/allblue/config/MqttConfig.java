package com.ssafy.allblue.config;

import java.nio.charset.StandardCharsets;

import org.eclipse.paho.mqttv5.client.MqttClient;
import org.eclipse.paho.mqttv5.client.MqttConnectionOptions;
import org.eclipse.paho.mqttv5.client.persist.MemoryPersistence;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

import com.ssafy.allblue.config.properties.MqttProperties;

@Configuration
public class MqttConfig {

	@Bean
	public MqttConnectionOptions mqttConnectionOptions(
		MqttProperties properties
	) {
		var options = new MqttConnectionOptions();
		options.setServerURIs(new String[] {properties.brokerUrl()});
		options.setKeepAliveInterval(Math.toIntExact(properties.keepAlive().toSeconds()));
		options.setCleanStart(false);
		options.setSessionExpiryInterval(properties.sessionExpiryInterval().toSeconds());

		options.setAutomaticReconnect(true);
		// 최소 1초, 최대 30초 간격으로 재시도
		options.setAutomaticReconnectDelay(1, 30);

		if (StringUtils.hasText(properties.username())) {
			options.setUserName(properties.username());
			options.setPassword(properties.password().getBytes(StandardCharsets.UTF_8));
		}
		return options;
	}

	@Bean
	public MqttClient mqttClient(MqttProperties properties
	) throws Exception {
		return new MqttClient(properties.brokerUrl(),
			properties.clientId(),
			new MemoryPersistence());
	}
}
