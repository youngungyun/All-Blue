-- 연결 상태 API 측정용 시드 데이터 (k6/connections/connections.js).
-- 사용법: psql -v count=10000 -f seed-connection-events.sql
--
-- 주의: connection_events를 비운다(TRUNCATE). 로컬 DB에서만 실행할 것.
--
-- 연결 상태 API는 "현재 시각 기준 최근 6시간"을 조회하므로 시각을 now() 기준 상대값으로 만든다.
-- 시간이 지나면 오래된 이벤트가 윈도우 밖으로 밀리므로 시드 직후에 측정한다.
-- 시드는 최근 24시간에 퍼지므로 건수의 약 1/4만 윈도우에 들어가고, 나머지는 윈도우 밖의 오래된 이벤트다.
--   0번 행        : 24시간 1분 전의 가장 오래된 이벤트 1건
--   1 ~ count-1번 : 최근 24시간에 균등 분포, 상태는 NORMAL / DELAYED / NORMAL / DISCONNECTED 순환

TRUNCATE connection_events RESTART IDENTITY;

INSERT INTO connection_events (changed_at, state)
SELECT
	CASE
		WHEN g = 0 THEN now() - interval '24 hours 1 minute'
		ELSE now() - interval '24 hours' + interval '24 hours' * g::float8 / :count
	END,
	(ARRAY['NORMAL', 'DELAYED', 'NORMAL', 'DISCONNECTED'])[1 + g % 4]
FROM generate_series(0, :count - 1) AS g;

-- 시드 결과 확인용
SELECT count(*) AS seeded_events, min(changed_at) AS oldest, max(changed_at) AS newest
FROM connection_events;
