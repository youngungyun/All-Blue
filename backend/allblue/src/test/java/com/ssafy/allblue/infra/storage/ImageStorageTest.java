package com.ssafy.allblue.infra.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willThrow;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URL;
import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.common.domain.CameraType;
import com.ssafy.allblue.config.properties.S3Properties;

import io.awspring.cloud.s3.ObjectMetadata;
import io.awspring.cloud.s3.S3Exception;
import io.awspring.cloud.s3.S3Template;
import software.amazon.awssdk.core.exception.SdkClientException;

@ExtendWith(MockitoExtension.class)
class ImageStorageTest {

	static final String BUCKET = "allblue-test";
	static final Duration TTL = Duration.ofMinutes(20);

	@Mock
	S3Template template;

	ImageStorage storage;

	@BeforeEach
	void setup() {
		storage = new ImageStorage(template, new S3Properties(BUCKET, "local", TTL));
	}

	@DisplayName("이미지 키는 {prefix}/{event_id}_{카메라}.jpg이다.")
	@ParameterizedTest
	@CsvSource({
		"FRONT, local/b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d_front.jpg",
		"BOTTOM, local/b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d_bottom.jpg"
	})
	void buildsCollectionImageKey(CameraType type, String expected) {
		// given
		var eventId = UUID.fromString("b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d");

		// when
		var key = storage.collectionImageKey(eventId, type);

		// then
		assertThat(key).isEqualTo(expected);
	}

	@DisplayName("설정한 버킷에 크기와 타입을 담아 업로드한다.")
	@Test
	void uploadsToBucketWithMetadata() {
		// given
		var input = new ByteArrayInputStream(new byte[] {1, 2, 3});

		// when
		storage.upload("local/a.jpg", input, 3L, "image/jpeg");

		// then
		var captor = ArgumentCaptor.forClass(ObjectMetadata.class);
		then(template).should().upload(eq(BUCKET), eq("local/a.jpg"), eq(input), captor.capture());
		assertThat(captor.getValue().getContentType()).isEqualTo("image/jpeg");
		assertThat(captor.getValue().getContentLength()).isEqualTo(3L);
	}

	@DisplayName("업로드가 S3 오류로 실패하면 여러 겹 감싼 S3Exception에서 SDK 예외를 꺼내 던진다.")
	@Test
	void unwrapsSdkExceptionOnUploadFailure() {
		// given
		var sdkException = SdkClientException.create("down");
		willThrow(new S3Exception("Failed to upload", new S3Exception("Simple upload failed.", sdkException)))
			.given(template).upload(eq(BUCKET), eq("local/a.jpg"), any(InputStream.class), any(ObjectMetadata.class));

		// when & then
		assertThatThrownBy(() -> storage.upload("local/a.jpg", new ByteArrayInputStream(new byte[] {1}), 1L,
			"image/jpeg"))
			.isSameAs(sdkException);
	}

	@DisplayName("업로드가 S3 밖의 이유로 실패하면 S3Exception을 그대로 던진다.")
	@Test
	void rethrowsNonSdkUploadFailure() {
		// given
		var failure = new S3Exception("Failed to upload", new IOException("read failed"));
		willThrow(failure)
			.given(template).upload(eq(BUCKET), eq("local/a.jpg"), any(InputStream.class), any(ObjectMetadata.class));

		// when & then
		assertThatThrownBy(() -> storage.upload("local/a.jpg", new ByteArrayInputStream(new byte[] {1}), 1L,
			"image/jpeg"))
			.isSameAs(failure);
	}

	@DisplayName("설정한 버킷에서 객체가 있는지 확인한다.")
	@Test
	void checksExistenceInBucket() {
		// given
		given(template.objectExists(BUCKET, "local/a.jpg")).willReturn(true);

		// when
		var exists = storage.exists("local/a.jpg");

		// then
		assertThat(exists).isTrue();
	}

	@DisplayName("설정한 유효 시간으로 presigned URL을 만든다.")
	@Test
	void createsPresignedUrlWithTtl() throws Exception {
		// given
		URL url = URI.create("https://s3.example/local/a.jpg?X-Amz-Signature=sig").toURL();
		given(template.createSignedGetURL(eq(BUCKET), eq("local/a.jpg"), any(Duration.class))).willReturn(url);

		// when
		var presigned = storage.presignedUrl("local/a.jpg");

		// then
		assertThat(presigned).isEqualTo(url.toString());
		then(template).should().createSignedGetURL(BUCKET, "local/a.jpg", TTL);
	}
}
