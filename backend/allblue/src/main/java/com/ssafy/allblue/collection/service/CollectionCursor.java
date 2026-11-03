package com.ssafy.allblue.collection.service;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Base64;
import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.data.domain.ScrollPosition;

import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;

/**
 * 수거 기록 조회 페이징용 커서. "{collected_at}|{id}"를 Base64로 인코딩한 값이다.
 */
public record CollectionCursor(
	Instant collectedAt,
	long id
) {

	private static final String DELIMITER = "|";

	static CollectionCursor from(Collection collection) {
		return new CollectionCursor(collection.getCollectedAt(), collection.getId());
	}

	/**
	 * keyset 스크롤 위치로 바꾼다. 키 이름은 정렬에 쓴 엔티티 필드명과 같아야 한다.
	 */
	ScrollPosition toPosition() {
		return ScrollPosition.forward(Map.of("collectedAt", collectedAt, "id", id));
	}

	public String encode() {
		var raw = collectedAt + DELIMITER + id;
		return Base64.getUrlEncoder().withoutPadding()
			.encodeToString(raw.getBytes(StandardCharsets.UTF_8));
	}

	/**
	 * 요청받은 문자열을 Base64로 디코딩한 후 collected_at과 id를 추출하여 {@link CollectionCursor}로 응답한다.
	 * 디코딩한 문자열의 형식이 올바르지 않거나 collected_at 또는 id를 파싱할 수 없으면 {@link BusinessException}를 던진다.
	 */
	static CollectionCursor decode(String value) throws BusinessException {
		try {
			var raw = new String(Base64.getUrlDecoder().decode(value),
				StandardCharsets.UTF_8);
			var parts = raw.split(Pattern.quote(DELIMITER), -1);
			if (parts.length != 2) {
				throw new IllegalArgumentException();
			}
			return new CollectionCursor(Instant.parse(parts[0]), Long.parseLong(parts[1]));
		} catch (IllegalArgumentException | DateTimeParseException e) {
			throw new BusinessException(ErrorCode.INVALID_REQUEST, "cursor 형식이 올바르지 않습니다.");
		}
	}
}
