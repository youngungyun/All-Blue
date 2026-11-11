package com.ssafy.allblue.mock.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willThrow;

import java.io.InputStream;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.common.domain.CameraType;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.infra.storage.ImageStorage;

import software.amazon.awssdk.core.exception.SdkClientException;

@ExtendWith(MockitoExtension.class)
class MockImageUploaderTest {

	static final UUID EVENT_ID = UUID.fromString("b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d");

	@Mock
	ImageStorage storage;

	MockImageUploader uploader;

	@BeforeEach
	void setup() {
		uploader = new MockImageUploader(storage);
		given(storage.collectionImageKey(EVENT_ID, CameraType.FRONT)).willReturn("local/front.jpg");
	}

	@DisplayName("종 이미지를 로봇과 같은 키로 전면·하단 두 번 올린다.")
	@Test
	void uploadsBothCameras() {
		// given
		given(storage.collectionImageKey(EVENT_ID, CameraType.BOTTOM)).willReturn("local/bottom.jpg");

		// when
		var uploaded = uploader.upload(EVENT_ID, Species.SEA_URCHIN);

		// then
		assertThat(uploaded).isTrue();
		then(storage).should().upload(eq("local/front.jpg"), any(InputStream.class), anyLong(), eq("image/jpeg"));
		then(storage).should().upload(eq("local/bottom.jpg"), any(InputStream.class), anyLong(), eq("image/jpeg"));
	}

	@DisplayName("S3에 올리지 못해도 예외를 던지지 않고 false를 돌려준다.")
	@Test
	void returnsFalseOnStorageFailure() {
		// given
		willThrow(SdkClientException.create("down"))
			.given(storage).upload(eq("local/front.jpg"), any(InputStream.class), anyLong(), eq("image/jpeg"));

		// when
		var uploaded = uploader.upload(EVENT_ID, Species.STARFISH);

		// then
		assertThat(uploaded).isFalse();
	}
}
