-- 수거 기록 API 측정용 시드 데이터 (k6/collections/collections.js).
-- 사용법: psql -v count=10000 -v days=30 -f seed-collections.sql
--
-- 주의: collections를 비운다(TRUNCATE). 로컬 DB에서만 실행할 것.
--
-- 요약 API는 "오늘·이번 주(KST)"를 조회하므로 시각을 now() 기준 상대값으로 만든다.
-- 이번 주 밖의 오래된 기록도 섞여 있어야 범위 조건과 인덱스의 효과가 드러난다.
--   collected_at : 최근 days일에 균등 분포. 실제 저장 순서처럼 id가 커질수록 최근 시각이다.
--   received_at  : collected_at 1초 뒤
--   species      : STARFISH 2 : SEA_URCHIN 1
--   depth_m      : 1.000~20.000, 50건마다 1건은 NULL(센서 이상)
--   image_key    : MQTT 저장과 같은 형식 local/{event_id}.jpg

TRUNCATE collections RESTART IDENTITY;

INSERT INTO collections (event_id, collected_at, received_at, species, depth_m, image_key)
SELECT
	s.event_id,
	s.collected_at,
	s.collected_at + interval '1 second',
	CASE WHEN s.g % 3 = 0 THEN 'SEA_URCHIN' ELSE 'STARFISH' END,
	-- g가 커지면 g * 7919가 integer 범위를 넘으므로 bigint로 계산한다
	CASE WHEN s.g % 50 = 0 THEN NULL ELSE 1 + (s.g::bigint * 7919 % 19001) / 1000.0 END,
	'local/' || s.event_id || '.jpg'
FROM (
	SELECT
		g,
		gen_random_uuid() AS event_id,
		now() - interval '1 day' * :days * (1 - g::float8 / :count) AS collected_at
	FROM generate_series(1, :count) AS g
) AS s
ORDER BY s.g;

-- 시드 결과 확인용
SELECT
	count(*) AS seeded_rows,
	count(*) FILTER (WHERE collected_at >= date_trunc('week', now() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul')
		AS this_week_rows,
	min(collected_at) AS oldest,
	max(collected_at) AS newest
FROM collections;
