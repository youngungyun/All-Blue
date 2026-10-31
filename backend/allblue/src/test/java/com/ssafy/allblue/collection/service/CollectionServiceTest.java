package com.ssafy.allblue.collection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.ScrollPosition;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.Window;
import org.springframework.data.jpa.domain.PredicateSpecification;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor.SpecificationFluentQuery;
import org.springframework.test.util.ReflectionTestUtils;

import com.ssafy.allblue.collection.dto.request.CollectionPageRequest;
import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;

@ExtendWith(MockitoExtension.class)
class CollectionServiceTest {

	static final Instant T1 = Instant.parse("2026-10-19T00:35:00.000Z");
	static final Instant T2 = Instant.parse("2026-10-19T00:36:00.000Z");

	@Mock
	CollectionRepository repository;

	@Mock
	SpecificationFluentQuery<Collection> query;

	CollectionService service;

	@BeforeEach
	void setup() {
		service = new CollectionService(repository);
	}

	static Collection collection(long id, Instant collectedAt, Species species, Float depthM) {
		var collection = Collection.of(UUID.randomUUID(), collectedAt, collectedAt, species, depthM, null);
		ReflectionTestUtils.setField(collection, "id", id);
		return collection;
	}

	static CollectionPageRequest request(SortOrder order, String cursor, int limit) {
		return new CollectionPageRequest(null, null, null, order, cursor, limit);
	}

	/**
	 * findBy에 넘긴 람다를 mock 플루언트 쿼리에 적용하고, 그 결과로 window를 돌려주게 한다.
	 */
	@SuppressWarnings("unchecked")
	void givenWindow(Window<Collection> window) {
		given(query.sortBy(any())).willReturn(query);
		given(query.limit(anyInt())).willReturn(query);
		given(query.scroll(any())).willReturn(window);
		given(repository.findBy(any(PredicateSpecification.class), any()))
			.willAnswer(invocation -> invocation
				.<Function<SpecificationFluentQuery<Collection>, Window<Collection>>>getArgument(1)
				.apply(query));
	}

	static Window<Collection> window(List<Collection> content, boolean hasNext) {
		return Window.from(content, i -> ScrollPosition.keyset(), hasNext);
	}

	@Nested
	@DisplayName("조회 조건")
	class QueryCondition {

		@DisplayName("커서가 없으면 처음 위치부터 조회한다.")
		@Test
		void scrollsFromInitialPositionWithoutCursor() {
			// given
			givenWindow(window(List.of(), false));

			// when
			service.getCollectionPage(request(SortOrder.ASC, null, 20));

			// then
			var captor = ArgumentCaptor.forClass(ScrollPosition.class);
			then(query).should().scroll(captor.capture());
			assertThat(captor.getValue().isInitial()).isTrue();
		}

		@DisplayName("커서가 있으면 디코딩한 위치부터 조회한다.")
		@Test
		void scrollsFromDecodedCursor() {
			// given
			givenWindow(window(List.of(), false));
			var cursor = new CollectionCursor(T1, 1522L);

			// when
			service.getCollectionPage(request(SortOrder.ASC, cursor.encode(), 20));

			// then
			then(query).should().scroll(cursor.toPosition());
		}

		@DisplayName("요청한 limit만큼 조회한다.")
		@Test
		void passesLimit() {
			// given
			givenWindow(window(List.of(), false));

			// when
			service.getCollectionPage(request(SortOrder.ASC, null, 37));

			// then
			then(query).should().limit(37);
		}

		@DisplayName("collectedAt, id 순으로 요청 방향(없으면 DESC)에 맞춰 정렬한다.")
		@ParameterizedTest(name = "order={0} -> {1}")
		@CsvSource({
			", DESC",
			"ASC, ASC",
			"DESC, DESC"
		})
		void sortsByCollectedAtThenId(SortOrder order, Sort.Direction expected) {
			// given
			givenWindow(window(List.of(), false));

			// when
			service.getCollectionPage(request(order, null, 20));

			// then
			then(query).should().sortBy(Sort.by(expected, "collectedAt", "id"));
		}

		@DisplayName("from, to, species를 모두 주고 from과 to가 같아도 조회한다.")
		@Test
		void queriesWithAllFilters() {
			// given
			givenWindow(window(List.of(), false));
			var request = new CollectionPageRequest(T1, T1, Species.SEA_URCHIN, SortOrder.DESC, null, 20);

			// when
			var response = service.getCollectionPage(request);

			// then
			assertThat(response.items()).isEmpty();
			then(repository).should().findBy(any(PredicateSpecification.class), any());
		}
	}

	@Nested
	@DisplayName("응답")
	class Response {

		@DisplayName("다음 페이지가 있으면 마지막 항목으로 다음 커서를 만든다.")
		@Test
		void returnsNextCursorFromLastItem() {
			// given
			var first = collection(1L, T1, Species.STARFISH, 2.35f);
			var last = collection(2L, T2, Species.SEA_URCHIN, 1.2f);
			givenWindow(window(List.of(first, last), true));

			// when
			var response = service.getCollectionPage(request(SortOrder.ASC, null, 2));

			// then
			assertThat(response.nextCursor()).isEqualTo(new CollectionCursor(T2, 2L).encode());
		}

		@DisplayName("다음 페이지가 없으면 다음 커서는 null이다.")
		@Test
		void returnsNullCursorOnLastPage() {
			// given
			givenWindow(window(List.of(collection(1L, T1, Species.STARFISH, 2.35f)), false));

			// when
			var response = service.getCollectionPage(request(SortOrder.ASC, null, 2));

			// then
			assertThat(response.nextCursor()).isNull();
		}

		@DisplayName("엔티티 값을 순서대로 응답 항목으로 바꾸고, depthM이 null이어도 그대로 담는다.")
		@Test
		void mapsEntitiesInOrder() {
			// given
			var first = collection(1L, T1, Species.STARFISH, 2.35f);
			var second = collection(2L, T2, Species.SEA_URCHIN, null);
			givenWindow(window(List.of(first, second), false));

			// when
			var response = service.getCollectionPage(request(SortOrder.ASC, null, 20));

			// then
			assertThat(response.items()).hasSize(2);
			var item = response.items().getFirst();
			assertThat(item.id()).isEqualTo(1L);
			assertThat(item.eventId()).isEqualTo(first.getEventId());
			assertThat(item.collectedAt()).isEqualTo(T1);
			assertThat(item.species()).isEqualTo(Species.STARFISH);
			assertThat(item.depthM()).isEqualTo(2.35f);
			assertThat(response.items().get(1).id()).isEqualTo(2L);
			assertThat(response.items().get(1).depthM()).isNull();
		}
	}

	@Nested
	@DisplayName("잘못된 요청")
	class InvalidRequest {

		@DisplayName("from이 to보다 나중이면 조회하지 않고 INVALID_REQUEST를 던진다.")
		@Test
		void rejectsFromAfterTo() {
			// given
			var request = new CollectionPageRequest(T2, T1, null, null, null, 20);

			// when & then
			assertInvalidRequest(request);
		}

		@DisplayName("커서 형식이 잘못되면 조회하지 않고 INVALID_REQUEST를 던진다.")
		@Test
		void rejectsMalformedCursor() {
			// given
			var request = request(SortOrder.ASC, "!!!", 20);

			// when & then
			assertInvalidRequest(request);
		}

		void assertInvalidRequest(CollectionPageRequest request) {
			assertThatThrownBy(() -> service.getCollectionPage(request))
				.isInstanceOf(BusinessException.class)
				.extracting(e -> ((BusinessException)e).getErrorCode())
				.isEqualTo(ErrorCode.INVALID_REQUEST);
			then(repository).should(never()).findBy(any(PredicateSpecification.class), any());
		}
	}
}
