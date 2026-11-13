package com.ssafy.allblue.collection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.domain.KeysetScrollPosition;
import org.springframework.data.domain.ScrollPosition;
import org.springframework.test.util.ReflectionTestUtils;

import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;

class CollectionCursorTest {

	static final Instant COLLECTED_AT = Instant.parse("2026-10-19T00:35:00.000Z");

	static String base64(String raw) {
		return Base64.getUrlEncoder().withoutPadding()
			.encodeToString(raw.getBytes(StandardCharsets.UTF_8));
	}

	@Nested
	@DisplayName("encode / decode")
	class EncodeDecode {

		@DisplayName("인코딩한 커서를 디코딩하면 collectedAt과 id가 그대로 복원된다.")
		@Test
		void decodesEncodedCursor() {
			// given
			var cursor = new CollectionCursor(COLLECTED_AT, 1522L);

			// when
			var decoded = CollectionCursor.decode(cursor.encode());

			// then
			assertThat(decoded).isEqualTo(cursor);
		}

		@DisplayName("마이크로초가 있는 시각도 밀리초로 잘리지 않고 복원된다.")
		@Test
		void keepsMicrosecondPrecision() {
			// given
			var collectedAt = Instant.parse("2026-10-19T00:35:00.123456Z");
			var cursor = new CollectionCursor(collectedAt, 1L);

			// when
			var decoded = CollectionCursor.decode(cursor.encode());

			// then
			assertThat(decoded.collectedAt()).isEqualTo(collectedAt);
		}

		@DisplayName("인코딩 결과는 URL에 그대로 쓸 수 있는 문자만 가진다.")
		@Test
		void encodesUrlSafe() {
			// given
			var cursor = new CollectionCursor(Instant.parse("2026-10-19T00:35:00.999999Z"), Long.MAX_VALUE);

			// when
			var encoded = cursor.encode();

			// then
			assertThat(encoded).matches("[A-Za-z0-9_-]+");
		}
	}

	@Nested
	@DisplayName("decode 실패")
	class DecodeFailure {

		@DisplayName("Base64가 아닌 문자열이면 INVALID_REQUEST를 던진다.")
		@ParameterizedTest
		@ValueSource(strings = {"!!!", "abc+/", "가나다"})
		void rejectsNonBase64(String value) {
			assertInvalidCursor(value);
		}

		@DisplayName("빈 문자열이면 INVALID_REQUEST를 던진다.")
		@Test
		void rejectsEmpty() {
			assertInvalidCursor("");
		}

		@DisplayName("디코딩한 값이 '시각|id' 형식이 아니면 INVALID_REQUEST를 던진다.")
		@ParameterizedTest
		@ValueSource(strings = {
			"no-delimiter",
			"2026-10-19T00:35:00Z|1|2",
			"2026-10-19T00:35:00Z|",
			"|1522",
			"not-a-time|1522",
			"2026-10-19T00:35:00Z|abc",
			"2026-10-19T00:35:00Z:1522"
		})
		void rejectsMalformedRaw(String raw) {
			assertInvalidCursor(base64(raw));
		}

		void assertInvalidCursor(String value) {
			assertThatThrownBy(() -> CollectionCursor.decode(value))
				.isInstanceOf(BusinessException.class)
				.extracting(e -> ((BusinessException)e).getErrorCode())
				.isEqualTo(ErrorCode.INVALID_REQUEST);
		}
	}

	@Nested
	@DisplayName("from / toPosition")
	class Conversion {

		@DisplayName("엔티티의 collectedAt과 id로 커서를 만든다.")
		@Test
		void createsFromEntity() {
			// given
			var collection = Collection.of(UUID.randomUUID(), COLLECTED_AT, COLLECTED_AT,
				Species.STARFISH, 2.35f, null, null);
			ReflectionTestUtils.setField(collection, "id", 1522L);

			// when
			var cursor = CollectionCursor.from(collection);

			// then
			assertThat(cursor).isEqualTo(new CollectionCursor(COLLECTED_AT, 1522L));
		}

		@DisplayName("정렬 필드명을 키로 하는 forward keyset 위치로 바뀐다.")
		@Test
		void convertsToForwardKeysetPosition() {
			// given
			var cursor = new CollectionCursor(COLLECTED_AT, 1522L);

			// when
			var position = cursor.toPosition();

			// then
			assertThat(position).isInstanceOf(KeysetScrollPosition.class);
			var keyset = (KeysetScrollPosition)position;
			assertThat(keyset.getDirection()).isEqualTo(ScrollPosition.Direction.FORWARD);
			assertThat(keyset.getKeys())
				.containsOnlyKeys("collectedAt", "id")
				.containsEntry("collectedAt", COLLECTED_AT)
				.containsEntry("id", 1522L);
		}
	}
}
