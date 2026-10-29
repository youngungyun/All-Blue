package com.ssafy.allblue.connection.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.ssafy.allblue.connection.entity.ConnectionEvent;

public interface ConnectionEventRepository extends JpaRepository<ConnectionEvent, Long> {

	Optional<ConnectionEvent> findTop1ByOrderByChangedAtDescIdDesc();
}
