package com.ssafy.allblue.collection.service;

import static com.ssafy.allblue.collection.service.CollectionQueryConditions.toSort;
import static com.ssafy.allblue.collection.service.CollectionQueryConditions.toSpecification;
import static com.ssafy.allblue.collection.service.CollectionQueryConditions.validateRange;
import static com.ssafy.allblue.common.time.TimeFormats.API_DATE_TIME;
import static com.ssafy.allblue.common.time.TimeFormats.KST;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.Objects;

import org.springframework.data.domain.ScrollPosition;
import org.springframework.data.domain.Window;
import org.springframework.stereotype.Service;

import com.ssafy.allblue.collection.dto.request.CollectionExportRequest;
import com.ssafy.allblue.collection.entity.Collection;
import com.ssafy.allblue.collection.repository.CollectionRepository;
import com.ssafy.allblue.common.domain.SortOrder;
import com.ssafy.allblue.common.error.BusinessException;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class CollectionExportService {

	/** CSV 내보내기에서 한 번에 읽는 레코드 수 */
	private static final int EXPORT_BATCH_SIZE = 1_000;
	/** CSV 첫 줄, 컬럼 이름 */
	private static final String CSV_HEADER =
		"id,collected_at,received_at,species,depth_m";
	private static final String CSV_LINE_END = "\r\n";
	/** 엑셀이 UTF-8로 열도록 맨 앞에 붙이는 BOM */
	private static final char UTF8_BOM = '\uFEFF';
	private static final DateTimeFormatter EXPORT_FILE_TIME =
		DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss");

	private final CollectionRepository repository;
	private final Clock clock;

	/**
	 * 조건에 맞는 수거 기록을 CSV로 쓴다. 목록 조회와 같은 keyset 스크롤로 {@value #EXPORT_BATCH_SIZE}건씩 읽어 바로 쓴다.
	 * 맨 앞에 BOM과 머리글을 쓰고, 기록이 없으면 머리글만 쓴다.
	 *
	 * <p>일부러 {@code @Transactional}을 붙이지 않는다. 배치마다 리포지토리 호출이 짧은 읽기 트랜잭션을 따로 열고 닫아서,
	 * 다 쓴 배치의 엔티티가 영속성 컨텍스트에 남지 않는다({@code open-in-view: false}).
	 * 전체를 한 트랜잭션으로 감싸면 읽은 엔티티가 끝까지 쌓여 배치로 나눈 의미가 없다.
	 *
	 * <p>{@code StreamingResponseBody} 안(비동기 스레드)에서 불린다. 조건 검증은 응답 전에 {@link #validateExport}에서 끝났다고 본다.
	 *
	 * @param out 응답 스트림. 닫지 않는다.
	 * @throws IOException 응답 스트림에 쓰지 못했을 때(클라이언트가 내려받기를 취소한 경우 등)
	 */
	public void writeCsv(CollectionExportRequest request, OutputStream out) throws IOException {
		var startedAt = clock.instant();
		var order = Objects.requireNonNullElse(request.order(), SortOrder.DESC);
		var sort = toSort(order);

		var writer = new BufferedWriter(new OutputStreamWriter(out,
			StandardCharsets.UTF_8));
		writer.write(UTF8_BOM);
		writer.write(CSV_HEADER);
		writer.write(CSV_LINE_END);

		long rows = 0;
		CollectionCursor cursor = null;
		Window<Collection> window;
		do {
			var current = cursor == null ? ScrollPosition.keyset() : cursor.toPosition();
			var spec = toSpecification(request.from(), request.to(), request.species(),
				order, cursor);
			window = repository.findBy(spec, q ->
				q.sortBy(sort).limit(EXPORT_BATCH_SIZE).scroll(current));
			for (var collection : window) {
				writer.write(toCsvLine(collection));
				writer.write(CSV_LINE_END);
			}
			rows += window.size();
			writer.flush();
			if (window.hasNext()) {
				cursor = CollectionCursor.from(window.getContent().getLast());
			}
		} while (window.hasNext());

		log.atInfo()
			.addKeyValue("rows", rows)
			.addKeyValue("duration_ms", Duration.between(startedAt, clock.instant()).toMillis())
			.log("Collection Export Completed");
	}

	/**
	 * CSV 내보내기 전 조건을 검증한다.
	 */
	public void validateExport(CollectionExportRequest request) throws BusinessException {
		validateRange(request.from(), request.to());
	}

	/**
	 * 내려받을 CSV 파일 이름. 요청 시각(KST)을 넣는다. 예: {@code collections-20261103-093012.csv}
	 */
	public String exportFilename() {
		return "collections-"
			+ EXPORT_FILE_TIME.format(Instant.now(clock).atZone(KST))
			+ ".csv";
	}

	/**
	 * CSV 한 줄을 만든다. 값에 쉼표·따옴표·줄바꿈이 들어갈 수 없는 필드(숫자, 시각, 종 이름)뿐이라 따옴표로 감싸지 않는다.
	 * 시각은 API와 같은 KST 형식, 종은 사람이 읽는 한국어 이름, 수심이 없으면(센서 이상) 빈칸이다.
	 */
	private static String toCsvLine(Collection collection) {
		return String.join(",",
			String.valueOf(collection.getId()),
			API_DATE_TIME.format(collection.getCollectedAt().atZone(KST)),
			API_DATE_TIME.format(collection.getReceivedAt().atZone(KST)),
			collection.getSpecies().getLabel(),
			collection.getDepthM() == null ? "" : collection.getDepthM().toString()
		);
	}
}
