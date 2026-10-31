package com.ssafy.allblue.collection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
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
import com.ssafy.allblue.collection.repository.CollectionSummaryRow;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;
import com.ssafy.allblue.infra.storage.ImageStorage;

@ExtendWith(MockitoExtension.class)
class CollectionServiceTest {

	static final Instant T1 = Instant.parse("2026-10-19T00:35:00.000Z");
	static final Instant T2 = Instant.parse("2026-10-19T00:36:00.000Z");

	@Mock
	CollectionRepository repository;

	@Mock
	SpecificationFluentQuery<Collection> query;

	@Mock
	ImageStorage storage;

	CollectionService service;

	@BeforeEach
	void setup() {
		service = new CollectionService(Clock.systemUTC(), repository, storage);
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

	@Nested
	@DisplayName("상세 조회")
	class Detail {

		@DisplayName("id에 맞는 수거 기록의 모든 값을 응답에 담는다.")
		@Test
		void mapsAllFields() {
			// given
			var eventId = UUID.randomUUID();
			var collection = Collection.of(eventId, T1, T2, Species.STARFISH, 2.35f, "collections/1522.jpg");
			ReflectionTestUtils.setField(collection, "id", 1522L);
			given(repository.findById(1522L)).willReturn(Optional.of(collection));
			given(storage.exists("collections/1522.jpg")).willReturn(true);
			given(storage.presignedUrl("collections/1522.jpg")).willReturn("https://s3.example/collections/1522.jpg?sig");

			// when
			var response = service.getDetail(1522L);

			// then
			assertThat(response.id()).isEqualTo(1522L);
			assertThat(response.eventId()).isEqualTo(eventId);
			assertThat(response.collectedAt()).isEqualTo(T1);
			assertThat(response.receivedAt()).isEqualTo(T2);
			assertThat(response.species()).isEqualTo(Species.STARFISH);
			assertThat(response.depthM()).isEqualTo(2.35f);
			assertThat(response.imageUrl()).isEqualTo("https://s3.example/collections/1522.jpg?sig");
		}

		@DisplayName("수심과 이미지가 없으면 null로 응답한다.")
		@Test
		void keepsNullDepthAndImage() {
			// given
			given(repository.findById(1L)).willReturn(Optional.of(collection(1L, T1, Species.SEA_URCHIN, null)));

			// when
			var response = service.getDetail(1L);

			// then
			assertThat(response.depthM()).isNull();
			assertThat(response.imageUrl()).isNull();
		}

		@DisplayName("image_key가 없으면 S3를 조회하지 않는다.")
		@Test
		void skipsStorageWithoutImageKey() {
			// given
			given(repository.findById(1L)).willReturn(Optional.of(collection(1L, T1, Species.STARFISH, 1.0f)));

			// when
			service.getDetail(1L);

			// then
			then(storage).should(never()).exists(anyString());
			then(storage).should(never()).presignedUrl(anyString());
		}

		@DisplayName("image_key가 있어도 S3에 이미지가 아직 없으면 imageUrl은 null이다.")
		@Test
		void returnsNullUrlWhenImageNotUploaded() {
			// given
			var collection = Collection.of(UUID.randomUUID(), T1, T2, Species.STARFISH, 1.0f, "local/1.jpg");
			ReflectionTestUtils.setField(collection, "id", 1L);
			given(repository.findById(1L)).willReturn(Optional.of(collection));
			given(storage.exists("local/1.jpg")).willReturn(false);

			// when
			var response = service.getDetail(1L);

			// then
			assertThat(response.imageUrl()).isNull();
			then(storage).should(never()).presignedUrl(anyString());
		}

		@DisplayName("id에 맞는 수거 기록이 없으면 NOT_FOUND를 던진다.")
		@Test
		void throwsNotFoundWhenMissing() {
			// given
			given(repository.findById(999L)).willReturn(Optional.empty());

			// when & then
			assertThatThrownBy(() -> service.getDetail(999L))
				.isInstanceOf(BusinessException.class)
				.extracting(e -> ((BusinessException)e).getErrorCode())
				.isEqualTo(ErrorCode.NOT_FOUND);
		}
	}

	@Nested
	@DisplayName("요약")
	class Summary {

		/**
		 * 시스템 시간대와 상관없이 KST로 계산하는지 보려고 Clock은 UTC로 고정한다.
		 */
		CollectionService serviceAt(String now) {
			return new CollectionService(Clock.fixed(Instant.parse(now), ZoneOffset.UTC), repository, storage);
		}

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
			serviceAt(now).getSummary();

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
			var response = serviceAt("2026-10-28T06:00:00Z").getSummary();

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
			var response = serviceAt("2026-10-28T06:00:00Z").getSummary();

			// then
			assertThat(response.today().total()).isZero();
			assertThat(response.thisWeek().total()).isZero();
		}
	}

	@Nested
	@DisplayName("수거 이벤트 저장")
	class Record {

		static final Instant NOW = Instant.parse("2026-10-28T06:00:00Z");

		CollectionService serviceAtNow() {
			return new CollectionService(Clock.fixed(NOW, ZoneOffset.UTC), repository, storage);
		}

		@DisplayName("서버 수신 시각과 event_id로 만든 이미지 키를 함께 저장한다.")
		@Test
		void insertsWithReceivedAtAndImageKey() {
			// given
			var eventId = UUID.randomUUID();
			given(storage.collectionImageKey(eventId)).willReturn("local/" + eventId + ".jpg");
			given(repository.insertIfAbsent(any(), any(), any(), any(), any(), any())).willReturn(1);

			// when
			serviceAtNow().record(eventId, T1, Species.SEA_URCHIN, 2.35f);

			// then
			then(repository).should()
				.insertIfAbsent(eventId, T1, NOW, "SEA_URCHIN", 2.35f, "local/" + eventId + ".jpg");
		}

		@DisplayName("수심이 null이어도 그대로 저장한다.")
		@Test
		void insertsNullDepth() {
			// given
			var eventId = UUID.randomUUID();
			given(storage.collectionImageKey(eventId)).willReturn("local/" + eventId + ".jpg");
			given(repository.insertIfAbsent(any(), any(), any(), any(), any(), any())).willReturn(1);

			// when
			serviceAtNow().record(eventId, T1, Species.STARFISH, null);

			// then
			then(repository).should()
				.insertIfAbsent(eventId, T1, NOW, "STARFISH", null, "local/" + eventId + ".jpg");
		}

		@DisplayName("이미 저장된 event_id면 예외 없이 무시한다.")
		@Test
		void ignoresDuplicateEvent() {
			// given
			var eventId = UUID.randomUUID();
			given(storage.collectionImageKey(eventId)).willReturn("local/" + eventId + ".jpg");
			given(repository.insertIfAbsent(any(), any(), any(), any(), any(), any())).willReturn(0);

			// when & then
			assertThatCode(() -> serviceAtNow().record(eventId, T1, Species.STARFISH, 1.0f))
				.doesNotThrowAnyException();
		}
	}
}
