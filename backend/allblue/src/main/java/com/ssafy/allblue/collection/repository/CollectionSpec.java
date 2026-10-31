package com.ssafy.allblue.collection.repository;

import static java.util.Objects.requireNonNull;

import java.time.Instant;

import org.jspecify.annotations.NonNull;
import org.springframework.data.jpa.domain.PredicateSpecification;

import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.common.domain.Species;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

/**
 * 정렬 조건 별 동적 쿼리를 위한 Spec를 명시하는 클래스
 */
@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class CollectionSpec {

	public static PredicateSpecification<Collection> collectedFrom(@NonNull Instant from) {
		requireNonNull(from);
		return (root, cb) ->
			cb.greaterThanOrEqualTo(root.get("collectedAt"), from);
	}

	public static PredicateSpecification<Collection> collectedUntil(@NonNull Instant to) {
		requireNonNull(to);
		return (root, cb) ->
			cb.lessThanOrEqualTo(root.get("collectedAt"), to);
	}

	public static PredicateSpecification<Collection> speciesIs(@NonNull Species species) {
		requireNonNull(species);
		return (root, cb) ->
			cb.equal(root.get("species"), species);
	}
}
