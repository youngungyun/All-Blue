package com.ssafy.allblue.connection.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.ssafy.allblue.connection.entity.ConnectionEvent;

public interface ConnectionEventRepository extends JpaRepository<ConnectionEvent, Long> {

	/**
	 * 가장 최근 연결 상태 1건을 구함
	 * 시간이 같을 시 ID가 가장 큰 값을 반환함
	 */
	Optional<ConnectionEvent> findTop1ByOrderByChangedAtDescIdDesc();

	/**
	 * 24시간 내의 연결 상태 연결 이벤트들을 시간 오름차순, ID 오름차순으로 구함
	 * @param from 24시간 전
	 */
	List<ConnectionEvent> findByChangedAtGreaterThanEqualOrderByChangedAtAscIdAsc(Instant from);

	/**
	 * 24시간 밖 가장 직전의 연결 상태를 응답한다.
	 * @param from 24시간 전
	 */
	Optional<ConnectionEvent> findTop1ByChangedAtLessThanOrderByChangedAtDescIdDesc(Instant from);
}
