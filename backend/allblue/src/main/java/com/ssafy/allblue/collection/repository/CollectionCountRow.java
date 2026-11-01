package com.ssafy.allblue.collection.repository;

import java.time.LocalDate;

/**
 * KST 기준 날짜·시간대·종 별 수거 기록 수 (기록이 있는 칸만 나온다.)
 */
public interface CollectionCountRow {

	LocalDate getDate();

	int getHour();

	String getSpecies();

	long getCount();
}
