package com.ssafy.allblue.robot.controller;

import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.ssafy.allblue.robot.service.RobotImageService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;

@Tag(name = "robot_image", description = "로봇 이미지 저장")
@RestController
@RequestMapping("/api/robots")
@RequiredArgsConstructor
public class RobotImageController {

	private final RobotImageService service;

	@Operation(summary = "로봇이 찍은 수거 이미지를 저장한다.")
	@PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public void upload(
		@RequestParam("event_id") UUID eventId,
		@RequestPart("front_image") MultipartFile frontImage,
		@RequestPart("bottom_image") MultipartFile bottomImage
	) {
		service.upload(eventId, frontImage, bottomImage);
	}
}
