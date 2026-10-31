package com.ssafy.allblue.infra.storage;

import java.io.InputStream;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.ssafy.allblue.config.properties.S3Properties;

import io.awspring.cloud.s3.ObjectMetadata;
import io.awspring.cloud.s3.S3Template;
import lombok.RequiredArgsConstructor;

/**
 * S3와 통신하며 presigned URL을 만든다.
 */
@Component
@RequiredArgsConstructor
public class ImageStorage {

	private final S3Template template;
	private final S3Properties properties;

	/**
	 * 수거 이벤트의 event_id를 기반으로 image key를 만든다.
	 */
	public String collectionImageKey(UUID eventId) {
		return
			"%s/%s.jpg".formatted(properties.keyPrefix(), eventId);
	}

	/**
	 * S3에 파일을 업로드한다.
	 * @param key image key
	 * @param input 이미지 전송 stream
	 * @param size 이미지 사이즈
	 * @param contentType
	 */
	public void upload(String key, InputStream input, long size, String contentType) {
		var metadata = ObjectMetadata.builder()
			.contentType(contentType)
			.contentLength(size)
			.build();

		template.upload(properties.bucket(), key, input, metadata);
	}

	public boolean exists(String key) {
		return template.objectExists(properties.bucket(), key);
	}

	/**
	 * S3 호출 없이 서버에서 서명을 계산한다.
	 */
	public String presignedUrl(String key) {
		return template.createSignedGetURL(properties.bucket(), key,
				properties.presignedUrlTtl())
			.toString();
	}
}
