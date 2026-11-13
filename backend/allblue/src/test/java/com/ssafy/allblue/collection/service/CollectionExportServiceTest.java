package com.ssafy.allblue.collection.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.times;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.ScrollPosition;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.Window;
import org.springframework.data.jpa.domain.PredicateSpecification;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor.SpecificationFluentQuery;
import org.springframework.test.util.ReflectionTestUtils;

import com.ssafy.allblue.collection.dto.request.CollectionExportRequest;
import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.domain.Species;
import com.ssafy.allblue.common.error.BusinessException;
import com.ssafy.allblue.common.error.ErrorCode;

@ExtendWith(MockitoExtension.class)
class CollectionExportServiceTest {

	static final Instant T1 = Instant.parse("2026-10-19T00:35:00.000Z");
	static final Instant T2 = Instant.parse("2026-10-19T00:36:00.000Z");

	/** 맨 앞의 BOM(U+FEFF)과 머리글 */
	static final String HEADER = (char)0xFEFF + "id,collected_at,received_at,species,depth_m";

	@Mock
	CollectionRepository repository;

	@Mock
	SpecificationFluentQuery<Collection> query;

	CollectionExportService service;

	@BeforeEach
	void setup() {
		service = new CollectionExportService(repository, Clock.systemUTC());
	}

	static Collection collection(long id, Instant collectedAt, Species species, Float depthM) {
		var collection = Collection.of(UUID.randomUUID(), collectedAt, collectedAt, species, depthM, null, null);
		ReflectionTestUtils.setField(collection, "id", id);
		return collection;
	}

	static CollectionExportRequest exportRequest(SortOrder order) {
		return new CollectionExportRequest(null, null, null, order);
	}

	static String[] lines(ByteArrayOutputStream out) {
		return out.toString(StandardCharsets.UTF_8).split("\r\n");
	}

	static Window<Collection> window(List<Collection> content, boolean hasNext) {
		return Window.from(content, i -> ScrollPosition.keyset(), hasNext);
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

	@DisplayName("BOM과 머리글 뒤에 기록을 KST 시각, 한국어 종 이름으로 한 줄씩 쓰고 수심이 없으면 빈칸으로 둔다.")
	@Test
	void writesRowsWithKstTimeAndBlankDepth() throws IOException {
		// given
		givenWindow(window(List.of(
			collection(1L, T1, Species.STARFISH, 2.5f),
			collection(2L, T2, Species.SEA_URCHIN, null)), false));
		var out = new ByteArrayOutputStream();

		// when
		service.writeCsv(exportRequest(null), out);

		// then
		assertThat(lines(out)).containsExactly(
			HEADER,
			"1,2026-10-19T09:35:00.000+09:00,2026-10-19T09:35:00.000+09:00,불가사리,2.5",
			"2,2026-10-19T09:36:00.000+09:00,2026-10-19T09:36:00.000+09:00,성게,");
	}

	@DisplayName("기록이 없으면 BOM과 머리글만 쓴다.")
	@Test
	void writesHeaderOnlyWhenEmpty() throws IOException {
		// given
		givenWindow(window(List.of(), false));
		var out = new ByteArrayOutputStream();

		// when
		service.writeCsv(exportRequest(SortOrder.ASC), out);

		// then
		assertThat(out.toString(StandardCharsets.UTF_8)).isEqualTo(HEADER + "\r\n");
	}

	@DisplayName("다음 배치가 있으면 마지막 기록 위치부터 5,000건씩 이어 읽고, 머리글은 한 번만 쓴다.")
	@Test
	@SuppressWarnings("unchecked")
	void readsNextBatchFromLastRow() throws IOException {
		// given
		var first = collection(1L, T1, Species.STARFISH, 1.0f);
		var second = collection(2L, T2, Species.SEA_URCHIN, 3.0f);
		given(query.sortBy(any())).willReturn(query);
		given(query.limit(anyInt())).willReturn(query);
		given(query.scroll(any()))
			.willReturn(window(List.of(first), true))
			.willReturn(window(List.of(second), false));
		given(repository.findBy(any(PredicateSpecification.class), any()))
			.willAnswer(invocation -> invocation
				.<Function<SpecificationFluentQuery<Collection>, Window<Collection>>>getArgument(1)
				.apply(query));
		var out = new ByteArrayOutputStream();

		// when
		service.writeCsv(exportRequest(SortOrder.ASC), out);

		// then
		var output = lines(out);
		assertThat(output).hasSize(3);
		assertThat(output[0]).isEqualTo(HEADER);
		assertThat(output[1]).startsWith("1,");
		assertThat(output[2]).startsWith("2,");
		var captor = ArgumentCaptor.forClass(ScrollPosition.class);
		then(query).should(times(2)).scroll(captor.capture());
		assertThat(captor.getAllValues().get(0).isInitial()).isTrue();
		assertThat(captor.getAllValues().get(1)).isEqualTo(CollectionCursor.from(first).toPosition());
		then(query).should(times(2)).limit(5_000);
	}

	@DisplayName("정렬을 주지 않으면 최신순(DESC)으로 내보낸다.")
	@Test
	void sortsDescByDefault() throws IOException {
		// given
		givenWindow(window(List.of(), false));

		// when
		service.writeCsv(exportRequest(null), new ByteArrayOutputStream());

		// then
		then(query).should().sortBy(Sort.by(Sort.Direction.DESC, "collectedAt", "id"));
	}

	@DisplayName("from이 to보다 늦으면 INVALID_REQUEST를 던지고 조회하지 않는다.")
	@Test
	void rejectsReversedRange() {
		// given
		var request = new CollectionExportRequest(T2, T1, null, null);

		// when, then
		assertThatThrownBy(() -> service.validateExport(request))
			.isInstanceOf(BusinessException.class)
			.extracting(e -> ((BusinessException)e).getErrorCode())
			.isEqualTo(ErrorCode.INVALID_REQUEST);
		then(repository).shouldHaveNoInteractions();
	}

	@DisplayName("from과 to가 같거나 비어 있으면 통과한다.")
	@Test
	void acceptsSameOrMissingRange() {
		// when, then
		assertThatCode(() -> service.validateExport(new CollectionExportRequest(T1, T1, null, null)))
			.doesNotThrowAnyException();
		assertThatCode(() -> service.validateExport(exportRequest(null)))
			.doesNotThrowAnyException();
	}

	@DisplayName("파일 이름에 요청 시각을 KST로 넣는다.")
	@Test
	void namesFileWithKstTime() {
		// given
		var fixed = new CollectionExportService(repository, Clock.fixed(T1, ZoneOffset.UTC));

		// when
		var filename = fixed.exportFilename();

		// then
		assertThat(filename).isEqualTo("collections-20261019-093500.csv");
	}
}
