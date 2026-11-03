---
name: persistence
description: JPA 엔티티와 리포지토리를 작성하거나 수정할 때 따르는 규칙
paths:
  - "src/main/java/**/entity/**"
  - "src/main/java/**/domain/**"
  - "src/main/java/**/repository/**"
  - "src/main/java/**/*Repository.java"
  - "src/main/java/**/*Entity.java"
---

# JPA 엔티티·리포지토리 규칙

## 엔티티

- 스키마의 기준은 Flyway 마이그레이션입니다. 엔티티는 스키마를 따라가며, 엔티티만 바꾸지 않습니다.
- `@Setter`를 클래스에 붙이지 않습니다. 상태 변경은 의도를 드러내는 메서드(예: `attachImage(String imageKey)`)로 합니다.
- 기본 생성자는 `protected`(`@NoArgsConstructor(access = AccessLevel.PROTECTED)`), 생성은 정적 팩토리나 빌더로 하고 필수 값을 그때 검증합니다.
- `TIMESTAMPTZ` 컬럼은 `Instant` 또는 `OffsetDateTime`으로 매핑합니다. `LocalDateTime`은 쓰지 않습니다.
- DB CHECK 제약이 있는 문자열 enum은 `AttributeConverter`로 소문자 snake_case 값과 매핑합니다. `@Enumerated(EnumType.STRING)`은 enum 이름(대문자)이 그대로 저장되므로 CHECK에 걸립니다.
- 엔티티를 API 응답이나 MQTT 페이로드로 그대로 내보내지 않습니다. DTO로 변환합니다.
- 연관관계는 기본 `LAZY`. `open-in-view: false`라서 트랜잭션 밖에서 지연 로딩하면 예외가 납니다.

## 리포지토리와 쿼리

- 대량 삭제·갱신(예: 보관 기간이 지난 `robot_states` 정리)은 엔티티를 불러오지 말고 `@Modifying` 벌크 쿼리로 합니다.
- 중복이 정상인 쓰기(QoS 1 재전송)는 조회 후 저장 대신 `INSERT ... ON CONFLICT DO NOTHING` 네이티브 쿼리를 우선 고려합니다.
- 조회 전용 화면 데이터는 엔티티 대신 인터페이스·record 프로젝션으로 필요한 컬럼만 가져옵니다.
- 결과가 커질 수 있는 조회에는 페이지나 시간 범위 조건을 둡니다.
- 새 조회 조건에는 마이그레이션에 인덱스가 있는지 확인합니다.
