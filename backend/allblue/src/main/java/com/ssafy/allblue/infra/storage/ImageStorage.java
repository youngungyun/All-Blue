package com.ssafy.allblue.infra.storage;

import java.io.InputStream;
import java.util.Locale;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.ssafy.allblue.common.domain.CameraType;
import com.ssafy.allblue.config.properties.S3Properties;

import io.awspring.cloud.s3.ObjectMetadata;
import io.awspring.cloud.s3.S3Exception;
import io.awspring.cloud.s3.S3Template;
import lombok.RequiredArgsConstructor;
import software.amazon.awssdk.core.exception.SdkException;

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
	public String collectionImageKey(UUID eventId, CameraType type) {
		return
			"%s/%s_%s.jpg".formatted(properties.keyPrefix(), eventId, type.name().toLowerCase(Locale.ROOT));
	}

	/**
	 * S3에 파일을 업로드한다.
	 * {@link S3Template#upload}는 S3 실패를 {@link S3Exception}으로 (여러 겹) 감싸서 던진다.
	 * 호출하는 쪽이 다른 S3 호출처럼 {@link SdkException}으로 처리할 수 있도록 원인의 SDK 예외를 꺼내 던진다.
	 *
	 * @throws SdkException S3에 올리지 못했을 때
	 * @throws S3Exception 입력을 읽지 못하는 등 S3 밖의 이유로 실패했을 때
	 */
	public void upload(String key, InputStream input, long size, String contentType) {
		var metadata = ObjectMetadata.builder()
			.contentType(contentType)
			.contentLength(size)
			.build();

		try {
			template.upload(properties.bucket(), key, input, metadata);
		} catch (S3Exception e) {
			for (var cause = e.getCause(); cause != null; cause = cause.getCause()) {
				if (cause instanceof SdkException sdkException) {
					throw sdkException;
				}
			}
			throw e;
		}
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
