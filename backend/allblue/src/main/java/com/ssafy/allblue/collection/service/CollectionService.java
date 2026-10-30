package com.ssafy.allblue.collection.service;

import static com.ssafy.allblue.collection.dto.response.CollectionPageResponse.CollectionResponse;
import static com.ssafy.allblue.collection.repository.CollectionSpecs.after;
import static com.ssafy.allblue.collection.repository.CollectionSpecs.collectedBefore;
import static com.ssafy.allblue.collection.repository.CollectionSpecs.collectedFrom;
import static com.ssafy.allblue.collection.repository.CollectionSpecs.speciesIs;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Objects;

import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.PredicateSpecification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.collection.dto.request.CollectionPageRequest;
import com.ssafy.allblue.collection.dto.response.CollectionPageResponse;
import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.common.domain.SortCondition;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CollectionService {

	private final CollectionRepository repository;

	@Transactional(readOnly = true)
	public CollectionPageResponse getCollectionPage(CollectionPageRequest request) {
		var sort = Objects.requireNonNullElse(request.sort(), SortCondition.COLLECTED_AT);
		var order = Objects.requireNonNullElse(request.order(), SortOrder.ASC);
		int limit = request.limit();

		// from과 to의 값 검증
		validateRange(request.from(), request.to());

		var specs = new ArrayList<PredicateSpecification<Collection>>();
		if (request.from() != null) {
			specs.add(collectedFrom(request.from()));
		}
		if (request.to() != null) {
			specs.add(collectedBefore(request.to()));
		}
		if (request.species() != null) {
			specs.add(speciesIs(request.species()));
		}
		if (request.cursor() != null) {
			var cursorRow = repository.findById(request.cursor())
				.orElseThrow(() -> new BusinessException(ErrorCode.INVALID_REQUEST));
			specs.add(after(cursorRow, sort, order));
		}

		var rows = repository.findBy(PredicateSpecification.allOf(specs),
			q -> q.sortBy(toSort(sort, order)).limit(limit + 1).all());

		var hasNext = rows.size() > limit;
		var page = hasNext ? rows.subList(0, limit) : rows;
		var nextCursor = hasNext ? String.valueOf(page.getLast().getId())
			: null;

		return new CollectionPageResponse(
			page.stream().map(this::fromEntity)
				.toList(),
			nextCursor);
	}

	private CollectionResponse fromEntity(Collection collection) {
		return CollectionResponse.builder()
			.id(collection.getId())
			.eventId(collection.getEventId())
			.collectedAt(collection.getCollectedAt())
			.depthM(collection.getDepthM())
			.species(collection.getSpecies())
			.build();
	}

	/**
	 * from과 to의 값을 검증하는 메서드
	 * from이 to보다 나중이면 {@link BusinessException}을 던진다.
	 */
	private void validateRange(Instant from, Instant to) throws BusinessException {
		if (from != null && to != null && from.isAfter(to)) {
			throw new BusinessException(ErrorCode.INVALID_REQUEST, "from은 to보다 같거나 먼저여야 합니다.");
		}
	}

	private static Sort toSort(SortCondition sort, SortOrder order) {
		var direction = order == SortOrder.ASC ? Sort.Direction.ASC : Sort.Direction.DESC;
		var property = switch (sort) {
			case COLLECTED_AT -> new Sort.Order(direction, "collectedAt");
			case DEPTH_M -> new Sort.Order(direction, "depthM").nullsLast();
		};
		return Sort.by(property, new Sort.Order(direction, "id"));
	}
}
