package com.ssafy.allblue.collection.controller;

import org.springframework.core.convert.converter.Converter;
import org.springframework.stereotype.Component;

import com.ssafy.allblue.common.domain.Range;

@Component
public class RangeConverter implements Converter<String, Range> {

	@Override
	public Range convert(String code) {
		return Range.fromCode(code);
	}
}
