package com.ssafy.allblue;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class AllblueApplication {

	static void main(String[] args) {
		SpringApplication.run(AllblueApplication.class, args);
	}
}
