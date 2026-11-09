package com.ssafy.allblue.robot.service;

import java.io.IOException;
import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import com.ssafy.allblue.common.domain.CameraType;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.infra.storage.ImageStorage;

import lombok.RequiredArgsConstructor;
import software.amazon.awssdk.core.exception.SdkException;

@Service
@RequiredArgsConstructor
public class RobotImageService {

	private final ImageStorage storage;

	/**
	 * 로봇에게 받은 이미지를 S3에 저장한다.
	 */
	public void upload(UUID eventId, MultipartFile frontImage, MultipartFile bottomImage) throws BusinessException {
		if (isInvalidImage(frontImage) || isInvalidImage(bottomImage)) {
			throw new BusinessException(ErrorCode.INVALID_REQUEST, "JPEG 이미지만 받을 수 있습니다.");
		}
		put(eventId, frontImage, CameraType.FRONT);
		put(eventId, bottomImage, CameraType.BOTTOM);
	}

	private void put(UUID eventId, MultipartFile image, CameraType type) throws BusinessException {
		try (var input = image.getInputStream()) {
			storage.upload(storage.collectionImageKey(eventId, type), input, image.getSize(),
				MediaType.IMAGE_JPEG_VALUE);
		} catch (IOException e) {
			throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, e,
				"이미지를 읽지 못했습니다.");
		} catch (SdkException e) {
			throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE, e,
				"이미지를 저장하지 못했습니다.");
		}
	}

	/**
	 * 이미지가 올바른 파일인지 확인힌다.
	 */
	private boolean isInvalidImage(MultipartFile image) {
		return image.isEmpty() || !MediaType.IMAGE_JPEG_VALUE.equals(image.getContentType());
	}
}
