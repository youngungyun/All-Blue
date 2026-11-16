-- 로봇 자세를 쿼터니언(qw, qx, qy, qz)에서 각도(roll, pitch, yaw, 도, -180~180)로 바꾼다.
-- robot_states는 보관 기간(기본 1일)이 지나면 지우는 데이터라 기존 값은 변환하지 않는다.
ALTER TABLE robot_states
    DROP COLUMN qw,
    DROP COLUMN qx,
    DROP COLUMN qy,
    DROP COLUMN qz,
    ADD COLUMN roll  REAL,
    ADD COLUMN pitch REAL,
    ADD COLUMN yaw   REAL; -- IMU 이상 시 3개 모두 NULL
