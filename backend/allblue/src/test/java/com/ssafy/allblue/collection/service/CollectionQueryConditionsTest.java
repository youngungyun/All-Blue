package com.ssafy.allblue.collection.service;

import static com.ssafy.allblue.collection.service.CollectionQueryConditions.toSort;
import static com.ssafy.allblue.collection.service.CollectionQueryConditions.toSpecification;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.ScrollPosition;
import org.springframework.data.domain.Window;

import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.support.container.PostgresContainerConfig;

/**
 * 커서 조건이 붙은 조회 조건이 실제 PostgreSQL에서 페이지 경계를 지키는지 확인한다.
 * 같은 collected_at을 가진 행이 페이지 경계에 걸리는 경우를 일부러 만든다.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(PostgresContainerConfig.class)
class CollectionQueryConditionsTest {

	static final Instant BASE = Instant.parse("2026-10-10T09:00:00Z");

	@Autowired
	CollectionRepository repository;

	/**
	 * 같은 시각 3건(BASE), 이후 2건(BASE+60s), 이전 2건(BASE-60s). 종은 번갈아 넣는다.
	 */
	List<Collection> saved;

	@BeforeEach
	void setUp() {
		saved = new ArrayList<>();
		saved.add(save(BASE, Species.STARFISH));
		saved.add(save(BASE, Species.SEA_URCHIN));
		saved.add(save(BASE, Species.STARFISH));
		saved.add(save(BASE.plusSeconds(60), Species.STARFISH));
		saved.add(save(BASE.plusSeconds(60), Species.SEA_URCHIN));
		saved.add(save(BASE.minusSeconds(60), Species.STARFISH));
		saved.add(save(BASE.minusSeconds(60), Species.SEA_URCHIN));
	}

	Collection save(Instant collectedAt, Species species) {
		return repository.saveAndFlush(
			Collection.of(UUID.randomUUID(), collectedAt, collectedAt, species, 3.5f, null, null));
	}

	Window<Collection> page(Instant from, Instant to, Species species,
		SortOrder order, CollectionCursor cursor, int limit) {
		var spec = toSpecification(from, to, species, order, cursor);
		var position = cursor == null ? ScrollPosition.keyset() : cursor.toPosition();
		return repository.findBy(spec, q -> q.sortBy(toSort(order)).limit(limit).scroll(position));
	}

	/**
	 * 내보내기처럼 마지막 행을 커서로 삼아 끝까지 읽고, 읽은 id를 순서대로 모은다.
	 */
	List<Long> readAllPages(Instant from, Instant to, Species species, SortOrder order, int limit) {
		var ids = new ArrayList<Long>();
		CollectionCursor cursor = null;
		Window<Collection> window;
		do {
			window = page(from, to, species, order, cursor, limit);
			window.forEach(c -> ids.add(c.getId()));
			if (window.hasNext()) {
				cursor = CollectionCursor.from(window.getContent().getLast());
			}
		} while (window.hasNext());
		return ids;
	}

	List<Long> expected(Instant from, Instant to, Species species, SortOrder order) {
		Comparator<Collection> byTimeThenId = Comparator.comparing(Collection::getCollectedAt)
			.thenComparing(Collection::getId);
		return saved.stream()
			.filter(c -> from == null || !c.getCollectedAt().isBefore(from))
			.filter(c -> to == null || !c.getCollectedAt().isAfter(to))
			.filter(c -> species == null || c.getSpecies() == species)
			.sorted(order == SortOrder.ASC ? byTimeThenId : byTimeThenId.reversed())
			.map(Collection::getId)
			.toList();
	}

	@Nested
	@DisplayName("커서로 이어 읽기")
	class Paging {

		@DisplayName("내림차순으로 페이지 경계가 같은 시각 행 중간에 걸려도 빠지거나 겹치는 행 없이 전부 읽는다.")
		@Test
		void descPagingReadsEveryRowOnceInOrder() {
			// when
			var result = readAllPages(null, null, null, SortOrder.DESC, 2);

			// then
			assertThat(result).containsExactlyElementsOf(expected(null, null, null, SortOrder.DESC));
		}

		@DisplayName("오름차순으로 페이지 경계가 같은 시각 행 중간에 걸려도 빠지거나 겹치는 행 없이 전부 읽는다.")
		@Test
		void ascPagingReadsEveryRowOnceInOrder() {
			// when
			var result = readAllPages(null, null, null, SortOrder.ASC, 2);

			// then
			assertThat(result).containsExactlyElementsOf(expected(null, null, null, SortOrder.ASC));
		}

		@DisplayName("한 페이지 크기가 1이어도 전부 읽는다.")
		@Test
		void pagingWithSizeOneReadsEveryRow() {
			// when
			var result = readAllPages(null, null, null, SortOrder.DESC, 1);

			// then
			assertThat(result).containsExactlyElementsOf(expected(null, null, null, SortOrder.DESC));
		}

		@DisplayName("종과 기간 필터가 있어도 필터에 맞는 행만 빠짐없이 읽는다.")
		@Test
		void pagingWithFiltersReadsOnlyMatchingRows() {
			// given
			var from = BASE;
			var to = BASE.plusSeconds(60);

			// when
			var result = readAllPages(from, to, Species.STARFISH, SortOrder.DESC, 2);

			// then
			assertThat(result).isNotEmpty();
			assertThat(result).containsExactlyElementsOf(expected(from, to, Species.STARFISH, SortOrder.DESC));
		}

		@DisplayName("남은 행이 페이지 크기와 같으면 다음 페이지가 없다고 알린다.")
		@Test
		void lastPageHasNoNextWhenExactlyFull() {
			// when
			var window = page(null, null, null, SortOrder.DESC, null, saved.size());

			// then
			assertThat(window.getContent()).hasSize(saved.size());
			assertThat(window.hasNext()).isFalse();
		}

		@DisplayName("커서가 마지막 행이면 빈 페이지를 반환한다.")
		@Test
		void returnsEmptyAfterLastRow() {
			// given
			var last = expected(null, null, null, SortOrder.DESC).getLast();
			var lastRow = saved.stream().filter(c -> c.getId().equals(last)).findFirst().orElseThrow();

			// when
			var window = page(null, null, null, SortOrder.DESC, CollectionCursor.from(lastRow), 10);

			// then
			assertThat(window.getContent()).isEmpty();
			assertThat(window.hasNext()).isFalse();
		}
	}

	@Nested
	@DisplayName("커서에 붙는 collected_at 범위 조건")
	class CursorBound {

		List<Long> idsOf(SortOrder order, CollectionCursor cursor) {
			var spec = toSpecification(null, null, null, order, cursor);
			return repository.findBy(spec, q -> q.all()).stream().map(Collection::getId).toList();
		}

		@DisplayName("커서가 없으면 범위 조건을 붙이지 않는다.")
		@Test
		void noBoundWithoutCursor() {
			// when
			var result = idsOf(SortOrder.DESC, null);

			// then
			assertThat(result).containsExactlyInAnyOrderElementsOf(saved.stream().map(Collection::getId).toList());
		}

		@DisplayName("내림차순에서는 커서와 같거나 이른 collected_at 행만 남기고, 같은 시각 행은 모두 남긴다.")
		@Test
		void descBoundKeepsSameOrEarlier() {
			// given
			var cursor = CollectionCursor.from(saved.get(1));

			// when
			var result = idsOf(SortOrder.DESC, cursor);

			// then
			var expectedIds = saved.stream()
				.filter(c -> !c.getCollectedAt().isAfter(BASE))
				.map(Collection::getId)
				.toList();
			assertThat(result).containsExactlyInAnyOrderElementsOf(expectedIds);
		}

		@DisplayName("오름차순에서는 커서와 같거나 늦은 collected_at 행만 남기고, 같은 시각 행은 모두 남긴다.")
		@Test
		void ascBoundKeepsSameOrLater() {
			// given
			var cursor = CollectionCursor.from(saved.get(1));

			// when
			var result = idsOf(SortOrder.ASC, cursor);

			// then
			var expectedIds = saved.stream()
				.filter(c -> !c.getCollectedAt().isBefore(BASE))
				.map(Collection::getId)
				.toList();
			assertThat(result).containsExactlyInAnyOrderElementsOf(expectedIds);
		}
	}
}
