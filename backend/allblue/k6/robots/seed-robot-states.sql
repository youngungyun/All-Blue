-- 로봇 상태 리플레이 API 측정용 시드 데이터 (k6/robots/robots.js).
-- 사용법: psql -v hours=24 -f seed-robot-states.sql
--
-- 주의: robot_states를 비운다(TRUNCATE). 로컬 DB에서만 실행할 것.
--
-- 리플레이 API는 "최근 1시간"을 조회하므로 시각을 now() 기준 상대값으로 만든다.
-- 보관 기간만큼 쌓인 오래된 상태가 섞여 있어야 테이블 크기가 조회에 주는 영향이 드러난다.
--   measured_at : now()부터 0.5초 간격으로 최근 hours시간 (시간당 7,200행)
--   roll·pitch·yaw : 도 단위 각도. roll(±10도), pitch(±8도), yaw(-180~180, 6분에 한 바퀴).
--                    50행마다 1행은 3개 모두 NULL(IMU 이상)
--   depth_m     : 2~8 m를 오가는 값. 50행마다 1행은 NULL(센서 이상), 각도가 NULL인 행과는 겹치지 않는다
--   rc          : 10초마다 8개 명령을 차례로 바꾼다

TRUNCATE robot_states;

INSERT INTO robot_states (measured_at, roll, pitch, yaw, depth_m, rc)
SELECT
	a.measured_at,
	CASE WHEN a.g % 50 = 0 THEN NULL ELSE 10 * sin(a.g / 40.0) END,
	CASE WHEN a.g % 50 = 0 THEN NULL ELSE 8 * sin(a.g / 70.0) END,
	CASE WHEN a.g % 50 = 0 THEN NULL ELSE (a.g % 720) * 0.5 - 180 END,
	CASE WHEN a.g % 50 = 25 THEN NULL ELSE 5 + 3 * sin(a.g / 600.0) END,
	(ARRAY['FORWARD', 'BACKWARD', 'LEFT', 'RIGHT', 'UP', 'DOWN', 'STOP', 'NO_SIGNAL'])[(a.g / 20) % 8 + 1]
FROM (
	SELECT
		g,
		-- PK가 measured_at이라 밀리초 단위로 맞춰 겹치지 않게 한다
		date_trunc('milliseconds', now()) - interval '500 milliseconds' * g AS measured_at
	FROM generate_series(0, :hours * 7200 - 1) AS g
) AS a;

-- 시드 결과 확인용
SELECT
	count(*) AS seeded_rows,
	count(*) FILTER (WHERE measured_at >= now() - interval '1 hour') AS last_hour_rows,
	min(measured_at) AS oldest,
	max(measured_at) AS newest
FROM robot_states;
