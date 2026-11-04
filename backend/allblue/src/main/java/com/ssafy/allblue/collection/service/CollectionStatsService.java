package com.ssafy.allblue.collection.service;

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

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.collection.dto.response.CollectionHeatmapResponse;
import com.ssafy.allblue.collection.dto.response.CollectionSummaryResponse;
import com.ssafy.allblue.collection.dto.response.CollectionTrendResponse;
import com.ssafy.allblue.collection.repository.CollectionCountRow;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.common.domain.Range;
import com.ssafy.allblue.common.domain.Species;

import lombok.RequiredArgsConstructor;

/**
 * 수거 기록의 요약, 추이, 히트맵 통계를 계산한다. 날짜 경계는 KST 기준이다.
 */
@Service
@RequiredArgsConstructor
public class CollectionStatsService {

	private static final int HOURS_PER_DAY = 24;

	private final Clock clock;
	private final CollectionRepository repository;

	@Transactional(readOnly = true)
	public CollectionSummaryResponse getSummary() {
		LocalDate today = getToday();
		var todayStart = today.atStartOfDay(KST).toInstant();
		var weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
			.atStartOfDay(KST).toInstant();

		var row = repository.summarize(todayStart, weekStart);
		var todaySummary = CollectionSummaryResponse.SpeciesCount.builder()
			.starfish(row.getTodayStarfish())
			.seaUrchin(row.getTodaySeaUrchin())
			.total(row.getTodayStarfish() + row.getTodaySeaUrchin())
			.build();
		var thisWeekSummary = CollectionSummaryResponse.SpeciesCount.builder()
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

	private CollectionHeatmapResponse.HeatmapRow toHeatmapRow(LocalDate date, long[] dayCounts, int lastHour) {
		var cells = new ArrayList<Long>(HOURS_PER_DAY);
		for (int hour = 0; hour < HOURS_PER_DAY; hour++) {
			// 아직 지나지 않은 시간은 null
			if (hour > lastHour) {
				cells.add(null);
			} else {
				cells.add(dayCounts == null ? 0L : dayCounts[hour]);
			}
		}
		return new CollectionHeatmapResponse.HeatmapRow(date, cells);
	}
}
