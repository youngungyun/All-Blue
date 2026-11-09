package com.ssafy.allblue.robot.service;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;

import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import com.ssafy.allblue.common.domain.CameraType;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.infra.storage.ImageStorage;

import software.amazon.awssdk.core.exception.SdkClientException;

@ExtendWith(MockitoExtension.class)
class RobotImageServiceTest {

	static final UUID EVENT_ID = UUID.fromString("b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d");
	static final byte[] JPEG = {(byte)0xFF, (byte)0xD8, (byte)0xFF, 0x00};

	@Mock
	ImageStorage storage;

	@InjectMocks
	RobotImageService service;

	static MockMultipartFile image(String name, String contentType, byte[] content) {
		return new MockMultipartFile(name, "collection.jpg", contentType, content);
	}

	static MockMultipartFile jpeg(String name) {
		return image(name, "image/jpeg", JPEG);
	}

	void stubKeys() {
		given(storage.collectionImageKey(EVENT_ID, CameraType.FRONT)).willReturn("local/" + EVENT_ID + "_front.jpg");
		given(storage.collectionImageKey(EVENT_ID, CameraType.BOTTOM))
			.willReturn("local/" + EVENT_ID + "_bottom.jpg");
	}

	@DisplayName("JPEG 이미지 두 장은 카메라별 키에 크기와 타입을 담아 각각 업로드한다.")
	@Test
	void uploadsBothImagesWithCameraKeys() {
		// given
		stubKeys();

		// when
		service.upload(EVENT_ID, jpeg("front_image"), jpeg("bottom_image"));

		// then
		then(storage).should().upload(eq("local/" + EVENT_ID + "_front.jpg"), any(InputStream.class),
			eq((long)JPEG.length), eq("image/jpeg"));
		then(storage).should().upload(eq("local/" + EVENT_ID + "_bottom.jpg"), any(InputStream.class),
			eq((long)JPEG.length), eq("image/jpeg"));
	}

	@DisplayName("한쪽이라도 빈 파일이면 둘 다 업로드하지 않고 INVALID_REQUEST를 던진다.")
	@Test
	void rejectsEmptyFile() {
		assertInvalidRequest(image("front_image", "image/jpeg", new byte[0]), jpeg("bottom_image"));
		assertInvalidRequest(jpeg("front_image"), image("bottom_image", "image/jpeg", new byte[0]));
	}

	@DisplayName("한쪽이라도 JPEG가 아니거나 타입이 없으면 둘 다 업로드하지 않고 INVALID_REQUEST를 던진다.")
	@ParameterizedTest
	@NullSource
	@ValueSource(strings = {"image/png", "application/octet-stream", "text/plain"})
	void rejectsNonJpeg(String contentType) {
		assertInvalidRequest(image("front_image", contentType, JPEG), jpeg("bottom_image"));
		assertInvalidRequest(jpeg("front_image"), image("bottom_image", contentType, JPEG));
	}

	@DisplayName("이미지를 읽지 못하면 원인 예외를 담아 INTERNAL_SERVER_ERROR를 던진다.")
	@Test
	void failsWhenImageUnreadable() throws IOException {
		// given
		var image = mock(MultipartFile.class);
		var cause = new IOException("broken");
		given(image.isEmpty()).willReturn(false);
		given(image.getContentType()).willReturn("image/jpeg");
		given(image.getInputStream()).willThrow(cause);

		// when & then
		assertThatThrownBy(() -> service.upload(EVENT_ID, image, jpeg("bottom_image")))
			.isInstanceOf(BusinessException.class)
			.hasCause(cause)
			.extracting(e -> ((BusinessException)e).getErrorCode())
			.isEqualTo(ErrorCode.INTERNAL_SERVER_ERROR);
		then(storage).should(never()).upload(anyString(), any(), anyLong(), anyString());
	}

	@DisplayName("S3 저장에 실패하면 원인 예외를 담아 STORAGE_UNAVAILABLE을 던진다.")
	@Test
	void failsWhenStorageUnavailable() {
		// given
		var cause = SdkClientException.create("s3 down");
		given(storage.collectionImageKey(EVENT_ID, CameraType.FRONT)).willReturn("local/" + EVENT_ID + "_front.jpg");
		willThrow(cause).given(storage).upload(anyString(), any(InputStream.class), anyLong(), anyString());

		// when & then
		assertThatThrownBy(() -> service.upload(EVENT_ID, jpeg("front_image"), jpeg("bottom_image")))
			.isInstanceOf(BusinessException.class)
			.hasCause(cause)
			.extracting(e -> ((BusinessException)e).getErrorCode())
			.isEqualTo(ErrorCode.STORAGE_UNAVAILABLE);
	}

	void assertInvalidRequest(MultipartFile front, MultipartFile bottom) {
		assertThatThrownBy(() -> service.upload(EVENT_ID, front, bottom))
			.isInstanceOf(BusinessException.class)
			.extracting(e -> ((BusinessException)e).getErrorCode())
			.isEqualTo(ErrorCode.INVALID_REQUEST);
		then(storage).should(never()).upload(anyString(), any(), anyLong(), anyString());
	}
}
