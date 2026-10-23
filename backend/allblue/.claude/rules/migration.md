---
name: migration
description: Flyway 마이그레이션 SQL을 작성하거나 수정할 때 따르는 규칙 (PostgreSQL 18)
paths:
  - "src/main/resources/db/migration/**"
---

# Flyway 마이그레이션 규칙

- 파일 이름: `V{번호}__{snake_case_설명}.sql`. 번호는 기존 최신 번호 + 1. 반복 마이그레이션(`R__`)은 쓰지 않습니다.
- `develop`/`main`에 올라간 파일은 고치지 않습니다. 변경은 새 파일로 추가합니다. (Flyway 훅과 셸 가드레일이 막습니다.)
- 파일 하나에는 하나의 목적만 담습니다. 테이블 생성과 무관한 데이터 수정을 섞지 않습니다.
- 맨 위에 무엇을 왜 바꾸는지 한국어 주석 한 줄을 씁니다.

## 타입과 제약

- 시각: `TIMESTAMPTZ`만 씁니다. `TIMESTAMP`(타임존 없음)는 쓰지 않습니다.
- 로봇이 보낸 시각과 서버가 받은 시각은 컬럼을 나눕니다 (예: `collected_at`, `received_at`).
- 문자열 enum: `VARCHAR(20)` + `CHECK (col IN (...))`. 값은 소문자 snake_case이고, Java enum 매핑과 정확히 같아야 합니다.
- 센서 값처럼 없을 수 있는 값은 NULL 허용하고, 의미를 주석으로 남깁니다.
- 외부에서 오는 식별자(예: `event_id`)는 `UNIQUE` 제약으로 중복을 막습니다.

## 인덱스와 성능

- 새 조회 조건(WHERE, ORDER BY, 시간 범위 정리 쿼리)을 추가하면 같은 마이그레이션에 인덱스를 함께 추가합니다.
- 큰 테이블의 인덱스 추가는 운영 중 잠금을 고려합니다. 필요하면 `CREATE INDEX CONCURRENTLY`를 별도 파일로 두고 이유를 적습니다.
- 데이터를 지우는 마이그레이션(`DROP`, `DELETE`, `TRUNCATE`)은 작성 전에 사용자에게 확인합니다.

## 함께 바꿀 것

- 엔티티(`ddl-auto: validate`)를 같은 작업에서 맞춥니다. 컬럼 이름, 타입, nullable, 길이가 일치해야 기동됩니다.
- 스키마를 바꾼 뒤에는 통합 테스트로 Flyway 적용과 엔티티 검증을 확인합니다.
