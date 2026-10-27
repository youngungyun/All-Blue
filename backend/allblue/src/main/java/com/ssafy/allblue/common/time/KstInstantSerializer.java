package com.ssafy.allblue.common.time;

import static com.ssafy.allblue.common.time.TimeFormats.API_DATE_TIME;
import static com.ssafy.allblue.common.time.TimeFormats.KST;

import java.time.Instant;

import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ser.std.StdSerializer;

/**
 * 서버가 응답할 때 자동으로 KST 시간대로 변경해주는 클래스
 * 서버 내에서는 Instant(UTC)로 다루고, 응답에는 KST 문자열을 사용한다.
 */
public class KstInstantSerializer extends StdSerializer<Instant> {

	public KstInstantSerializer() {
		super(Instant.class);
	}

	@Override
	public void serialize(Instant value, JsonGenerator gen, SerializationContext ctxt) throws JacksonException {
		gen.writeString(API_DATE_TIME.format(value.atZone(KST)));
	}
}
