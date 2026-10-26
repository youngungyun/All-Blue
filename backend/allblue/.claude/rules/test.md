---
name: test
description: 테스트 코드(src/test)를 작성하거나 수정할 때 따르는 규칙
paths:
  - "src/test/**"
---

# 테스트 규칙

## 종류와 위치

- 테스트는 대상 클래스와 같은 패키지에 `{대상}Test`로 둡니다.
- 단위 테스트: 스프링 컨텍스트 없이 순수 자바로. 도메인 규칙, 변환, 검증 로직은 여기서 다룹니다.
- 통합 테스트: DB·MQTT·Flyway가 실제로 필요할 때만. `src/test/java/com/ssafy/allblue/support`의 `IntegrationTestSupport`를 상속합니다. 컨텍스트와 PostgreSQL 컨테이너(Testcontainers)가 함께 준비됩니다. MQTT가 필요하면 하위 클래스에 `@Import(MosquittoContainerConfig.class)`를 붙입니다. 테스트마다 새 컨텍스트를 만드는 설정(`@MockitoBean` 남발, 테스트별 프로퍼티)은 컨텍스트 캐시를 깨므로 꼭 필요할 때만 씁니다.
- 테스트용 DB·브로커는 Testcontainers가 띄웁니다. `docker compose`로 직접 띄우거나 로컬 DB·브로커(`localhost:5432`, `localhost:1883`)에 접속하게 만들지 않습니다.
- 테스트 간 데이터가 섞이지 않게 각 테스트가 자기 데이터를 만들고 정리합니다. 실행 순서에 의존하지 않습니다.

## 작성 방식

- 메서드 이름은 영어 camelCase로 동작을 설명하고, `@DisplayName`에 한국어로 시나리오를 씁니다.
- 본문은 given / when / then 주석으로 나눕니다.
- 단언은 AssertJ(`assertThat`)를 씁니다.
- 비동기 처리(MQTT 수신 후 저장)는 `Thread.sleep` 대신 Awaitility(`await().atMost(...)`)로 기다립니다.
- 시간에 의존하는 로직은 `Clock`을 주입해 고정된 시각으로 테스트합니다.

## 꼭 다룰 경우

- 성공 경로 하나로 끝내지 않습니다. 실패 경로와 경계값을 함께 씁니다.
- 이 프로젝트에서 특히 확인할 것:
  - 같은 `event_id` 메시지를 두 번 받아도 한 번만 저장되는지
  - 이미지가 메타데이터보다 먼저·나중에 와도 `image_key`가 채워지는지
  - 센서 값이 `null`인 메시지가 저장되는지
  - 잘못된 enum 값이나 필수 필드 누락이 거부되는지

## 하지 않을 것

- 테스트를 통과시키려고 단언을 약하게 바꾸거나, `@Disabled`를 붙이거나, 테스트를 지우지 않습니다. 그래야 한다면 이유와 함께 사용자에게 먼저 확인합니다.
- 운영 코드에 테스트 전용 분기를 넣지 않습니다.
