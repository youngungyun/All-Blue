package com.ssafy.allblue.collection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.mock;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.ssafy.allblue.collection.repository.CollectionCountRow;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.collection.repository.CollectionSummaryRow;
import com.ssafy.allblue.common.domain.Range;
import com.ssafy.allblue.common.domain.Species;

@ExtendWith(MockitoExtension.class)
class CollectionStatsServiceTest {

	// 2026-10-21(수) 13:20 KST
	static final String WED_13_20_KST = "2026-10-21T04:20:00Z";
	// 2026-10-15 00:00 KST, 위 시각 기준 7d의 시작
	static final Instant SEVEN_DAYS_FROM = Instant.parse("2026-10-14T15:00:00Z");

	@Mock
	CollectionRepository repository;

	/**
	 * 시스템 시간대와 상관없이 KST로 계산하는지 보려고 Clock은 UTC로 고정한다.
	 */
	CollectionStatsService serviceAtUtc(String now) {
		return new CollectionStatsService(Clock.fixed(Instant.parse(now), ZoneOffset.UTC), repository);
	}

	/**
	 * 집계 쿼리 결과 한 행. 기록이 있는 칸만 나오므로 테스트에서도 필요한 칸만 만든다.
	 */
	static CollectionCountRow countRow(String date, int hour, Species species, long count) {
		return new CollectionCountRow() {
			@Override
			public LocalDate getDate() {
				return LocalDate.parse(date);
			}

			@Override
			public int getHour() {
				return hour;
			}

			@Override
			public String getSpecies() {
				return species.name();
			}

			@Override
			public long getCount() {
				return count;
			}
		};
	}

	@Nested
	@DisplayName("요약")
	class Summary {

		@DisplayName("오늘은 KST 0시부터, 이번 주는 KST 월요일 0시부터 집계한다.")
		@ParameterizedTest(name = "now={0}")
		@CsvSource({
			// 수요일 15:00 KST
			"2026-10-28T06:00:00Z, 2026-10-27T15:00:00Z, 2026-10-25T15:00:00Z",
			// 월요일 00:00:00 KST 정각이면 오늘과 이번 주 시작이 같다
			"2026-10-25T15:00:00Z, 2026-10-25T15:00:00Z, 2026-10-25T15:00:00Z",
			// 일요일 23:59:59.999 KST, 지난달에 걸친 주
			"2026-11-01T14:59:59.999Z, 2026-10-31T15:00:00Z, 2026-10-25T15:00:00Z",
			// 목요일 08:59 KST (UTC로는 아직 수요일)
			"2026-10-28T23:59:00Z, 2026-10-28T15:00:00Z, 2026-10-25T15:00:00Z"
		})
		void queriesFromKstBoundaries(String now, Instant expectedToday, Instant expectedWeek) {
			// given
			given(repository.summarize(any(), any())).willReturn(mock(CollectionSummaryRow.class));

			// when
			serviceAtUtc(now).getSummary();

			// then
			then(repository).should().summarize(expectedToday, expectedWeek);
		}

		@DisplayName("종별 수를 그대로 담고 합계를 더해 응답한다.")
		@Test
		void mapsCountsWithTotal() {
			// given
			var row = mock(CollectionSummaryRow.class);
			given(row.getTodayStarfish()).willReturn(12L);
			given(row.getTodaySeaUrchin()).willReturn(5L);
			given(row.getWeekStarfish()).willReturn(58L);
			given(row.getWeekSeaUrchin()).willReturn(21L);
			given(repository.summarize(any(), any())).willReturn(row);

			// when
			var response = serviceAtUtc("2026-10-28T06:00:00Z").getSummary();

			// then
			assertThat(response.today().starfish()).isEqualTo(12L);
			assertThat(response.today().seaUrchin()).isEqualTo(5L);
			assertThat(response.today().total()).isEqualTo(17L);
			assertThat(response.thisWeek().starfish()).isEqualTo(58L);
			assertThat(response.thisWeek().seaUrchin()).isEqualTo(21L);
			assertThat(response.thisWeek().total()).isEqualTo(79L);
		}

		@DisplayName("수거 기록이 없으면 모든 수가 0이다.")
		@Test
		void returnsZerosWhenEmpty() {
			// given
			given(repository.summarize(any(), any())).willReturn(mock(CollectionSummaryRow.class));

			// when
			var response = serviceAtUtc("2026-10-28T06:00:00Z").getSummary();

			// then
			assertThat(response.today().total()).isZero();
			assertThat(response.thisWeek().total()).isZero();
		}
	}

	@Nested
	@DisplayName("수거 추이")
	class Trend {

		@DisplayName("오늘을 포함한 range 일수만큼, 시작일 KST 0시부터 조회해 날짜 오름차순으로 응답한다.")
		@ParameterizedTest(name = "range={0}")
		@CsvSource({
			"DAY_7, 2026-10-14T15:00:00Z, 7, 2026-10-15",
			"DAY_30, 2026-09-21T15:00:00Z, 30, 2026-09-22"
		})
		void queriesFromStartOfRange(Range range, Instant expectedFrom, int expectedDays, LocalDate expectedFirst) {
			// given
			given(repository.countByDateHourSpecies(any())).willReturn(List.of());

			// when
			var response = serviceAtUtc(WED_13_20_KST).getCollectionTrend(range);

			// then
			then(repository).should().countByDateHourSpecies(expectedFrom);
			assertThat(response.range()).isEqualTo(range);
			assertThat(response.days()).hasSize(expectedDays);
			assertThat(response.days().getFirst().date()).isEqualTo(expectedFirst);
			assertThat(response.days().getLast().date()).isEqualTo(LocalDate.parse("2026-10-21"));
			assertThat(response.days()).extracting(day -> day.date()).isSorted();
		}

		@DisplayName("시간대를 합쳐 날짜·종별 수와 합계를 담고, 기록이 없는 날과 종은 0으로 채운다.")
		@Test
		void sumsHoursAndFillsZeros() {
			// given
			given(repository.countByDateHourSpecies(any())).willReturn(List.of(
				countRow("2026-10-15", 9, Species.STARFISH, 5),
				countRow("2026-10-15", 10, Species.STARFISH, 3),
				countRow("2026-10-15", 10, Species.SEA_URCHIN, 3),
				countRow("2026-10-17", 14, Species.STARFISH, 2)
			));

			// when
			var days = serviceAtUtc(WED_13_20_KST).getCollectionTrend(Range.DAY_7).days();

			// then
			assertThat(days.get(0).starfish()).isEqualTo(8L);
			assertThat(days.get(0).seaUrchin()).isEqualTo(3L);
			assertThat(days.get(0).total()).isEqualTo(11L);
			// 10-16: 기록 없음
			assertThat(days.get(1).starfish()).isZero();
			assertThat(days.get(1).seaUrchin()).isZero();
			assertThat(days.get(1).total()).isZero();
			// 10-17: 성게 기록 없음
			assertThat(days.get(2).starfish()).isEqualTo(2L);
			assertThat(days.get(2).seaUrchin()).isZero();
			assertThat(days.get(2).total()).isEqualTo(2L);
		}

		@DisplayName("UTC로는 전날이어도 KST 날짜를 오늘로 잡는다.")
		@Test
		void usesKstDate() {
			// given: 2026-10-20T23:59Z = 2026-10-21 08:59 KST
			given(repository.countByDateHourSpecies(any())).willReturn(List.of());

			// when
			var days = serviceAtUtc("2026-10-20T23:59:00Z").getCollectionTrend(Range.DAY_7).days();

			// then
			then(repository).should().countByDateHourSpecies(SEVEN_DAYS_FROM);
			assertThat(days.getLast().date()).isEqualTo(LocalDate.parse("2026-10-21"));
		}
	}

	@Nested
	@DisplayName("수거 히트맵")
	class Heatmap {

		static List<Long> zerosUntil(int lastHour) {
			var cells = new ArrayList<Long>(Collections.nCopies(lastHour + 1, 0L));
			cells.addAll(Collections.nCopies(23 - lastHour, null));
			return cells;
		}

		@DisplayName("오늘을 포함한 range 일수만큼 날짜 오름차순 행을 만들고, 행마다 24칸이다.")
		@ParameterizedTest(name = "range={0}")
		@CsvSource({
			"DAY_7, 2026-10-14T15:00:00Z, 7",
			"DAY_30, 2026-09-21T15:00:00Z, 30"
		})
		void buildsRowsForRange(Range range, Instant expectedFrom, int expectedRows) {
			// given
			given(repository.countByDateHourSpecies(any())).willReturn(List.of());

			// when
			var response = serviceAtUtc(WED_13_20_KST).getCollectionHeatmap(range, null);

			// then
			then(repository).should().countByDateHourSpecies(expectedFrom);
			assertThat(response.range()).isEqualTo(range);
			assertThat(response.rows()).hasSize(expectedRows);
			assertThat(response.rows()).allSatisfy(row -> assertThat(row.counts()).hasSize(24));
			assertThat(response.rows().getLast().date()).isEqualTo(LocalDate.parse("2026-10-21"));
		}

		@DisplayName("지난 날은 24칸 모두 숫자이고 기록이 없으면 0이다.")
		@Test
		void fillsPastDaysWithZeros() {
			// given
			given(repository.countByDateHourSpecies(any())).willReturn(List.of());

			// when
			var rows = serviceAtUtc(WED_13_20_KST).getCollectionHeatmap(Range.DAY_7, null).rows();

			// then
			assertThat(rows.subList(0, 6))
				.allSatisfy(row -> assertThat(row.counts()).containsOnly(0L));
		}

		@DisplayName("오늘 행은 지금 시간대까지 숫자이고, 그 뒤 시간대는 null이다.")
		@Test
		void leavesFutureHoursOfTodayNull() {
			// given
			given(repository.countByDateHourSpecies(any())).willReturn(List.of(
				countRow("2026-10-21", 13, Species.STARFISH, 2)
			));

			// when
			var today = serviceAtUtc(WED_13_20_KST).getCollectionHeatmap(Range.DAY_7, null).rows().getLast();

			// then
			var expected = zerosUntil(13);
			expected.set(13, 2L);
			assertThat(today.counts()).containsExactlyElementsOf(expected);
		}

		@DisplayName("KST 0시 직후에는 오늘 행의 0시만 숫자이고, 23시대에는 null이 없다.")
		@ParameterizedTest(name = "now={0}, last hour={1}")
		@CsvSource({
			// 2026-10-21 00:00 KST
			"2026-10-20T15:00:00Z, 0",
			// 2026-10-21 23:59:59 KST
			"2026-10-21T14:59:59Z, 23"
		})
		void followsKstHourBoundary(String now, int lastHour) {
			// given
			given(repository.countByDateHourSpecies(any())).willReturn(List.of());

			// when
			var today = serviceAtUtc(now).getCollectionHeatmap(Range.DAY_7, null).rows().getLast();

			// then
			assertThat(today.date()).isEqualTo(LocalDate.parse("2026-10-21"));
			assertThat(today.counts()).containsExactlyElementsOf(zerosUntil(lastHour));
		}

		@DisplayName("species가 없으면 같은 칸의 두 종을 합친다.")
		@Test
		void sumsBothSpeciesWithoutFilter() {
			// given
			given(repository.countByDateHourSpecies(any())).willReturn(List.of(
				countRow("2026-10-15", 9, Species.STARFISH, 4),
				countRow("2026-10-15", 9, Species.SEA_URCHIN, 1)
			));

			// when
			var first = serviceAtUtc(WED_13_20_KST).getCollectionHeatmap(Range.DAY_7, null).rows().getFirst();

			// then
			assertThat(first.counts().get(9)).isEqualTo(5L);
		}

		@DisplayName("species를 주면 그 종만 센다.")
		@Test
		void countsOnlySelectedSpecies() {
			// given
			given(repository.countByDateHourSpecies(any())).willReturn(List.of(
				countRow("2026-10-15", 9, Species.STARFISH, 4),
				countRow("2026-10-15", 9, Species.SEA_URCHIN, 1),
				countRow("2026-10-16", 10, Species.SEA_URCHIN, 3)
			));

			// when
			var rows = serviceAtUtc(WED_13_20_KST).getCollectionHeatmap(Range.DAY_7, Species.STARFISH).rows();

			// then
			assertThat(rows.get(0).counts().get(9)).isEqualTo(4L);
			assertThat(rows.get(1).counts()).containsOnly(0L);
		}
	}
}
