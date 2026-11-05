--- 수거 기록 페이지 조회용 인덱스
CREATE INDEX idx_collections_collected_at_id ON
	collections (collected_at ASC, id ASC);

--- 연결 기록 시간순 인덱스
CREATE INDEX idx_connection_events_changed_at_id ON
	connection_events (changed_at ASC, id ASC);
