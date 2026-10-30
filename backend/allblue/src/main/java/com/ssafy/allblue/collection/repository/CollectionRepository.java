package com.ssafy.allblue.collection.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.ssafy.allblue.collection.entity.Collection;

public interface CollectionRepository
	extends JpaRepository<Collection, Long> {
}
