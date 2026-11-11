package com.ssafy.allblue.mock.service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.EnumMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.common.domain.CameraType;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.infra.storage.ImageStorage;

import lombok.extern.slf4j.Slf4j;
import software.amazon.awssdk.core.exception.SdkException;

/**
 * 목 수거 기록의 이미지를 로봇과 같은 키로 S3에 올린다. 상세 화면에서 실제 기록처럼 이미지가 보이게 하려는 것이다.
 * 이미지는 종마다 하나(classpath {@code mock/images/{종}.jpg})이고 전면·하단 카메라에 같은 이미지를 쓴다.
 * 이미지를 못 읽으면 생성자에서 실패하므로(기동 실패) 상속을 막는다.
 */
@Slf4j
@Component
public final class MockImageUploader {

	private final ImageStorage storage;
	private final Map<Species, byte[]> images = new EnumMap<>(Species.class);

	public MockImageUploader(ImageStorage storage) {
		this.storage = storage;
		for (var species : Species.values()) {
			images.put(species, read(species));
		}
	}

	/**
	 * 전면·하단 이미지를 올린다. 실패해도 예외를 던지지 않는다.
	 * 이미지가 없어도 수거 기록은 보여 줄 수 있어서, 시연이 멈추지 않도록 WARN만 남긴다.
	 *
	 * @return 두 이미지를 모두 올렸는지
	 */
	public boolean upload(UUID eventId, Species species) {
		var image = images.get(species);
		try {
			for (var camera : CameraType.values()) {
				storage.upload(storage.collectionImageKey(eventId, camera), new ByteArrayInputStream(image),
					image.length, MediaType.IMAGE_JPEG_VALUE);
			}
			return true;
		} catch (SdkException e) {
			log.atWarn()
				.addKeyValue("event_id", eventId)
				.setCause(e)
				.log("Mock Image Upload Failed");
			return false;
		}
	}

	private static byte[] read(Species species) {
		var resource = new ClassPathResource("mock/images/%s.jpg".formatted(species.name().toLowerCase(Locale.ROOT)));
		try (var input = resource.getInputStream()) {
			return input.readAllBytes();
		} catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}
}
