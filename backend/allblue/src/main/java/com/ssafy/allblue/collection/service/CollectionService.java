package com.ssafy.allblue.collection.service;

import static com.ssafy.allblue.collection.dto.response.CollectionPageResponse.CollectionResponse;
import static com.ssafy.allblue.collection.service.CollectionQueryConditions.toSort;
import static com.ssafy.allblue.collection.service.CollectionQueryConditions.toSpecification;
import static com.ssafy.allblue.collection.service.CollectionQueryConditions.validateRange;

import java.time.Clock;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.ScrollPosition;
import org.springframework.data.domain.Window;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.collection.dto.request.CollectionPageRequest;
import com.ssafy.allblue.collection.dto.response.CollectionDetailResponse;
import com.ssafy.allblue.collection.dto.response.CollectionPageResponse;
import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.collection.event.CollectionSavedEvent;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.common.domain.CameraType;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.infra.storage.ImageStorage;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import software.amazon.awssdk.core.exception.SdkException;

@Slf4j
@Service
@RequiredArgsConstructor
public class CollectionService {

	private final Clock clock;
	private final CollectionRepository repository;
	private final ApplicationEventPublisher publisher;
	private final ImageStorage storage;

	@Transactional(readOnly = true)
	public CollectionPageResponse getCollectionPage(CollectionPageRequest request) {
		var order = Objects.requireNonNullElse(request.order(), SortOrder.DESC);
		int limit = request.limit();

		// from과 to의 값 검증
		validateRange(request.from(), request.to());

		var cursor = request.cursor() == null ? null : CollectionCursor.decode(request.cursor());
		var position = cursor == null
			? ScrollPosition.keyset()
			: cursor.toPosition();

		// keyset 조건과 다음 페이지 존재 여부는 Spring Data가 처리
		Window<Collection> window = repository.findBy(
			toSpecification(request.from(), request.to(), request.species(),
				order, cursor),
			q -> q.sortBy(toSort(order))
				.limit(limit).scroll(position));

		var nextCursor = window.hasNext()
			? CollectionCursor.from(window.getContent().getLast()).encode()
			: null;

		return new CollectionPageResponse(
			window.stream().map(this::fromEntity).toList(),
			nextCursor
		);
	}

	public CollectionDetailResponse getDetail(Long id) throws BusinessException {
		return repository.findById(id)
			.map(this::fromEntityToDetail)
			.orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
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

	private CollectionDetailResponse fromEntityToDetail(Collection collection) {
		return CollectionDetailResponse.builder()
			.id(collection.getId())
			.eventId(collection.getEventId())
			.collectedAt(collection.getCollectedAt())
			.receivedAt(collection.getReceivedAt())
			.species(collection.getSpecies())
			.depthM(collection.getDepthM())
			.frontImageUrl(toImageUrl(collection.getFrontImageKey()))
			.bottomImageUrl(toImageUrl(collection.getBottomImageKey()))
			.build();
	}

	/**
	 * 수거 이벤트를 저장한다. 같은 event_id는 한 번만 저장한다.
	 * 메타데이터와 이미지는 별도로 전송되므로 두 카메라의 image key는 event_id로 미리 만들어 저장한다.
	 */
	public void record(UUID eventId, Instant collectedAt, Species species, Float depthM) {
		repository.insertIfAbsent(eventId, collectedAt, Instant.now(clock),
				species.name(), depthM,
				storage.collectionImageKey(eventId, CameraType.FRONT),
				storage.collectionImageKey(eventId, CameraType.BOTTOM))
			.ifPresentOrElse(
				saved -> publisher.publishEvent(new CollectionSavedEvent(
					saved.getId(), saved.getEventId(), saved.getCollectedAt(), saved.getSpecies(), saved.getDepthM()
				)),
				() -> log.atDebug().log("Duplicate Collection Ignored")
			);
	}

	/**
	 * image key가 없거나 해당 이미지가 S3에 없으면 null을 응답한다.
	 * 이미지가 존재하면 presigned URL을 응답한다.
	 */
	private String toImageUrl(String imageKey) {
		if (imageKey == null) {
			return null;
		}
		try {
			return storage.exists(imageKey) ? storage.presignedUrl(imageKey) : null;
		} catch (SdkException e) { // S3 내부 예외 시 로깅 후 null 응답
			log.atWarn()
				.setCause(e)
				.log("S3 Server Unavailable");
			return null;
		}
	}

}
