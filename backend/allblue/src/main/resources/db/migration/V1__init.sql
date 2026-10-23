-- ALL Blue 모니터링 대시보드 DB 스키마 (PostgreSQL)

-- 수거 기록
CREATE TABLE collections (
                             id           BIGSERIAL    PRIMARY KEY,
                             event_id     UUID         NOT NULL UNIQUE,          -- 로봇 생성, MQTT QoS 1 중복 방지
                             collected_at TIMESTAMPTZ  NOT NULL,                 -- 로봇 수거 시각
                             received_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),   -- 서버 수신 시각
                             species      VARCHAR(20)  NOT NULL CHECK (species IN ('starfish', 'sea_urchin')),
                             depth_m      REAL,                                  -- 센서 이상 시 NULL
                             image_key    VARCHAR(255)                           -- S3 키 collections/{event_id}.jpg. 이미지 없으면 NULL
);
COMMENT ON COLUMN collections.image_key IS '이미지와 메타데이터는 비동기로 도착. 이미지 저장 후 UPDATE, 메타데이터 저장 후 S3 존재 확인으로 채움';

-- 로봇 연결 상태 변경 이력 (상태가 바뀔 때만 기록)
CREATE TABLE connection_events (
                                   id     BIGSERIAL    PRIMARY KEY,
                                   changed_at  TIMESTAMPTZ  NOT NULL,                  -- 상태 변경 시각
                                   state  VARCHAR(20)  NOT NULL CHECK (state IN ('normal', 'delayed', 'disconnected', 'unknown'))
);

-- 로봇 상태 (0.5초, 리플레이용, 최근 1시간만 보관)
CREATE TABLE robot_states (
                              measured_at  TIMESTAMPTZ  PRIMARY KEY,              -- 로봇 측정 시각
                              qw       REAL,
                              qx       REAL,
                              qy       REAL,
                              qz       REAL,                                      -- IMU 이상 시 4개 모두 NULL
                              depth_m  REAL,                                      -- 센서 이상 시 NULL
                              rc       VARCHAR(20)  CHECK (rc IN ('forward', 'backward', 'left', 'right', 'up', 'down', 'stop', 'no_signal'))
);

-- 저장: INSERT INTO robot_states (...) VALUES (...) ON CONFLICT (measured_at) DO NOTHING;
-- 정리(1분마다): DELETE FROM robot_states WHERE measured_at < now() - interval '1 hour';