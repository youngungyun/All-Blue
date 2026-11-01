package com.ssafy.allblue.collection.service;

import static com.ssafy.allblue.collection.dto.response.CollectionHeatmapResponse.HeatmapRow;
import static com.ssafy.allblue.collection.dto.response.CollectionPageResponse.CollectionResponse;
import static com.ssafy.allblue.collection.dto.response.CollectionSummaryResponse.SpeciesCount;
import static com.ssafy.allblue.collection.repository.CollectionSpec.collectedFrom;
import static com.ssafy.allblue.collection.repository.CollectionSpec.collectedUntil;
import static com.ssafy.allblue.collection.repository.CollectionSpec.speciesIs;
import static com.ssafy.allblue.common.time.TimeFormats.KST;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.ScrollPosition;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.Window;
import org.springframework.data.jpa.domain.PredicateSpecification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.collection.dto.request.CollectionPageRequest;
import com.ssafy.allblue.collection.dto.response.CollectionDetailResponse;
import com.ssafy.allblue.collection.dto.response.CollectionHeatmapResponse;
import com.ssafy.allblue.collection.dto.response.CollectionPageResponse;
import com.ssafy.allblue.collection.dto.response.CollectionSummaryResponse;
import com.ssafy.allblue.collection.dto.response.CollectionTrendResponse;
import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.collection.event.CollectionSavedEvent;
import com.ssafy.allblue.collection.repository.CollectionCountRow;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.common.domain.Range;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.infra.storage.ImageStorage;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class CollectionService {

	private static final int HOURS_PER_DAY = 24;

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

		var specs = new ArrayList<PredicateSpecification<Collection>>();
		if (request.from() != null) {
			specs.add(collectedFrom(request.from()));
		}
		if (request.to() != null) {
			specs.add(collectedUntil(request.to()));
		}
		if (request.species() != null) {
			specs.add(speciesIs(request.species()));
		}
		var position = request.cursor() == null
			? ScrollPosition.keyset()
			: CollectionCursor.decode(request.cursor()).toPosition();

		// keyset 조건과 다음 페이지 존재 여부는 Spring Data가 처리
		Window<Collection> window = repository.findBy(PredicateSpecification.allOf(specs),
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

	@Transactional(readOnly = true)
	public CollectionSummaryResponse getSummary() {
		LocalDate today = getToday();
		var todayStart = today.atStartOfDay(KST).toInstant();
		var weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
			.atStartOfDay(KST).toInstant();

		var row = repository.summarize(todayStart, weekStart);
		var todaySummary = SpeciesCount.builder()
			.starfish(row.getTodayStarfish())
			.seaUrchin(row.getTodaySeaUrchin())
			.total(row.getTodayStarfish() + row.getTodaySeaUrchin())
			.build();
		var thisWeekSummary = SpeciesCount.builder()
			.starfish(row.getWeekStarfish())
			.seaUrchin(row.getWeekSeaUrchin())
			.total(row.getWeekStarfish() + row.getWeekSeaUrchin())
			.build();

		return new CollectionSummaryResponse(
			todaySummary, thisWeekSummary
		);
	}

	@Transactional(readOnly = true)
	public CollectionTrendResponse getCollectionTrend(Range range) {
		LocalDate today = getToday();
		LocalDate from = getStartDate(today, range);
		List<CollectionCountRow> rows = repository.countByDateHourSpecies(
			from.atStartOfDay(KST).toInstant()
		);

		var counts = new HashMap<LocalDate, Map<Species, Long>>();
		for (var row : rows) {
			counts.computeIfAbsent(row.getDate(), d -> new EnumMap<>(Species.class))
				.merge(Species.valueOf(row.getSpecies()), row.getCount(), Long::sum);
		}

		var days = from.datesUntil(today.plusDays(1))
			.map(date -> {
				var day = counts.getOrDefault(date, Map.of());
				var starfish = day.getOrDefault(Species.STARFISH, 0L);
				var seaUrchin = day.getOrDefault(Species.SEA_URCHIN, 0L);
				return new CollectionTrendResponse.Day(date,
					starfish, seaUrchin, starfish + seaUrchin);
			})
			.toList();
		return new CollectionTrendResponse(range, days);
	}

	@Transactional(readOnly = true)
	public CollectionHeatmapResponse getCollectionHeatmap(Range range, Species species) {
		// now를 한 번만 구하고 같은 now로 나머지도 구한다.
		var now = Instant.now(clock);
		var today = LocalDate.ofInstant(now, KST);
		int currentHour = now.atZone(KST).getHour();
		var startDate = getStartDate(today, range);

		var rows = repository.countByDateHourSpecies(startDate.atStartOfDay(KST).toInstant());

		var counts = new HashMap<LocalDate, long[]>();
		for (var row : rows) {
			// 선택하지 않은 종이면 넘어감
			if (species != null && species != Species.valueOf(row.getSpecies())) {
				continue;
			}
			counts.computeIfAbsent(row.getDate(), d -> new long[HOURS_PER_DAY])[row.getHour()] += row.getCount();
		}

		var heatmapRows = startDate.datesUntil(today.plusDays(1))
			.map(date -> toHeatmapRow(date, counts.get(date),
				date.equals(today) ? currentHour : HOURS_PER_DAY - 1))
			.toList();

		return new CollectionHeatmapResponse(range, heatmapRows);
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
			.imageUrl(toImageUrl(collection.getImageKey()))
			.build();
	}

	/**
	 * 수거 이벤트를 저장한다. 같은 event_id는 한 번만 저장한다.
	 * 메타데이터와 이미지는 별도로 전송되므로 image_key는 나중에 따로 저장한다.
	 */
	public void record(UUID eventId, Instant collectedAt, Species species, Float depthM) {
		repository.insertIfAbsent(eventId, collectedAt, Instant.now(clock),
				species.name(), depthM, storage.collectionImageKey(eventId))
			.ifPresentOrElse(
				saved -> publisher.publishEvent(new CollectionSavedEvent(
					saved.getId(), saved.getEventId(), saved.getCollectedAt(), saved.getSpecies(), saved.getDepthM()
				)),
				() -> log.atDebug().log("Duplicate Collection Ignored")
			);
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

	private static Sort toSort(SortOrder order) {
		var direction = order == SortOrder.ASC
			? Sort.Direction.ASC
			: Sort.Direction.DESC;
		return Sort.by(direction, "collectedAt", "id");
	}

	/**
	 * image key가 없거나 해당 이미지가 S3에 없으면 null을 응답한다.
	 * 이미지가 존재하면 presigned URL을 응답한다.
	 */
	private String toImageUrl(String imageKey) {
		if (imageKey == null || !storage.exists(imageKey)) {
			return null;
		}
		return storage.presignedUrl(imageKey);
	}

	private LocalDate getToday() {
		return LocalDate.now(clock.withZone(KST));
	}

	/**
	 * Range 기반으로 오늘 기준 시작일을 구한다.
	 */
	private LocalDate getStartDate(LocalDate today, Range range) {
		var startDate = today.minus(range.getValue() - 1, range.getUnit());
		return startDate;
	}

	private HeatmapRow toHeatmapRow(LocalDate date, long[] dayCounts, int lastHour) {
		var cells = new ArrayList<Long>(HOURS_PER_DAY);
		for (int hour = 0; hour < HOURS_PER_DAY; hour++) {
			// 아직 지나지 않은 시간은 null
			if (hour > lastHour) {
				cells.add(null);
			} else {
				cells.add(dayCounts == null ? 0L : dayCounts[hour]);
			}
		}
		return new HeatmapRow(date, cells);
	}
}
