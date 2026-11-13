package com.ssafy.allblue.collection.service;

import static com.ssafy.allblue.collection.repository.CollectionSpec.collectedFrom;
import static com.ssafy.allblue.collection.repository.CollectionSpec.collectedUntil;
import static com.ssafy.allblue.collection.repository.CollectionSpec.speciesIs;

import java.time.Instant;
import java.util.ArrayList;

import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.PredicateSpecification;

import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

/**
 * 수거 기록 조회와 CSV 내보내기가 같이 쓰는 조회 조건을 만들고 검증한다.
 */
@NoArgsConstructor(access = AccessLevel.PRIVATE)
final class CollectionQueryConditions {

	/**
	 * from과 to의 값을 검증하는 메서드
	 * from이 to보다 나중이면 {@link BusinessException}을 던진다.
	 */
	static void validateRange(Instant from, Instant to) throws BusinessException {
		if (from != null && to != null && from.isAfter(to)) {
			throw new BusinessException(ErrorCode.INVALID_REQUEST, "from은 to보다 같거나 먼저여야 합니다.");
		}
	}

	/**
	 * 값이 없는 조건은 빼고 모두 AND로 묶는다.
	 * cursor가 있으면 {@code collected <= 커서 값}(ASC는 @code >=} 조건을 추가하여 인덱스를 사용할 수 있도록 한다.
	 */
	static PredicateSpecification<Collection> toSpecification(Instant from, Instant to, Species species,
		SortOrder order, CollectionCursor cursor) {
		var specs = new ArrayList<PredicateSpecification<Collection>>();
		if (from != null) {
			specs.add(collectedFrom(from));
		}
		if (to != null) {
			specs.add(collectedUntil(to));
		}
		if (species != null) {
			specs.add(speciesIs(species));
		}
		if (cursor != null) {
			specs.add(order == SortOrder.ASC
				? collectedFrom(cursor.collectedAt())
				: collectedUntil(cursor.collectedAt()));
		}

		return PredicateSpecification.allOf(specs);
	}

	static Sort toSort(SortOrder order) {
		var direction = order == SortOrder.ASC
			? Sort.Direction.ASC
			: Sort.Direction.DESC;
		return Sort.by(direction, "collectedAt", "id");
	}
}
