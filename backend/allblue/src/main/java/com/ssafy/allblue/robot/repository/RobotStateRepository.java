package com.ssafy.allblue.robot.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.allblue.robot.entity.RobotState;

public interface RobotStateRepository extends JpaRepository<RobotState, Instant> {

	@Transactional
	@Modifying
	@Query(value = """
		INSERT INTO robot_states (measured_at, qw, qx, qy, qz, depth_m, rc)
		VALUES (:measuredAt, :qw, :qx, :qy, :qz, :depthM, :rc)
		ON CONFLICT (measured_at) DO NOTHING
		""", nativeQuery = true)
	int insertIfAbsent(Instant measuredAt, Float qw, Float qx, Float qy, Float qz,
		Float depthM, String rc);

	List<RobotState> findByMeasuredAtBetweenOrderByMeasuredAtAsc(Instant from, Instant to);

	Optional<RobotState> findTopByOrderByMeasuredAtDesc();

	@Transactional
	@Modifying
	@Query("DELETE FROM RobotState s WHERE s.measuredAt < :before")
	int deleteByMeasuredAtBefore(@Param("before") Instant before);
}
