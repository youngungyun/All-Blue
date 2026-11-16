---
name: mqtt
description: MQTT 수신·발행 코드(Paho v5 클라이언트, 메시지 핸들러, 페이로드)를 작성하거나 수정할 때 따르는 규칙
paths:
  - "src/main/java/**/mqtt/**"
  - "src/main/java/**/*Mqtt*.java"
  - "src/main/java/**/*Message*Handler*.java"
---

# MQTT 처리 규칙

## 수신은 멱등하게

- QoS 1이라 같은 메시지가 두 번 이상 올 수 있습니다. 같은 메시지를 다시 처리해도 결과가 같아야 합니다.
  - 수거 이벤트: `event_id`(로봇이 생성한 UUID) 기준으로 중복 저장하지 않습니다.
  - 로봇 상태: `measured_at` 기준 `ON CONFLICT DO NOTHING`.
- 중복은 예외가 아니라 정상 흐름입니다. 중복 때문에 ERROR 로그를 남기지 않습니다(DEBUG 정도).

## 순서를 가정하지 않기

- 수거 이미지와 메타데이터는 어느 쪽이 먼저 올지 모릅니다.
  - 카메라 2대(전면·하단)의 `front_image_key`, `bottom_image_key`는 `event_id`로 정해지므로 메타데이터를 저장할 때 함께 채웁니다.
  - 이미지가 실제로 올라왔는지는 상세 조회 때 S3에서 카메라별로 확인합니다. 아직 없는 쪽은 `frontImageUrl`/`bottomImageUrl`을 `null`로 응답합니다.
- 상태 메시지도 늦게 도착할 수 있습니다. "가장 최근 값"은 수신 순서가 아니라 로봇 측정 시각으로 판단합니다.

## 콜백 스레드를 막지 않기

- Paho 콜백(`messageArrived`) 안에서 오래 걸리는 작업(DB 트랜잭션 여러 개, S3 업로드)을 직접 하지 않습니다. 파싱·검증 후 별도 실행기나 서비스로 넘깁니다.
- 콜백에서 예외를 밖으로 던지지 않습니다. 잡아서 로그를 남기고 다음 메시지를 계속 받습니다. 한 메시지의 실패가 수신 전체를 멈추면 안 됩니다.

## 페이로드

- 페이로드는 전용 DTO(record)로 파싱하고, 엔티티로 바로 역직렬화하지 않습니다.
- 필수 필드 누락, 알 수 없는 enum 값, 잘못된 형식은 검증 단계에서 걸러내고 원본 토픽과 함께 WARN 로그를 남깁니다.
- 센서 이상으로 값이 `null`인 것은 정상 입력입니다(`depth_m`, IMU 각도 `angle`. roll·pitch·yaw 3개가 함께 null).
- 시각은 UTC 기준 `Instant`로 다룹니다.

## Paho 사용 주의

- `MqttClient.subscribe(String topicFilter, int qos, IMqttMessageListener listener)`는 쓰지 않습니다. Paho 1.2.5에서 자기 자신을 재귀 호출해 `StackOverflowError`가 납니다.
- 리스너로 구독할 때는 배열 형태를 씁니다.
  ```java
  client.subscribe(
  	new MqttSubscription[] {new MqttSubscription(topic, qos)},
  	new IMqttMessageListener[] {listener});
  ```
  또는 `setCallback(...)`으로 `messageArrived`를 받고 리스너 없는 `subscribe(topic, qos)`를 씁니다.
- Paho를 업그레이드하면 이 제약이 사라졌는지 확인한 뒤 이 항목을 고칩니다.

## 설정과 연결

- 브로커 주소, 클라이언트 ID, 계정은 `app.mqtt.*` 설정에서 읽습니다(`@ConfigurationProperties`). 코드에 하드코딩하지 않습니다.
- 연결이 끊겼을 때 자동 재연결과 재구독이 되도록 합니다. 연결 상태 변화는 `connection_events`에 상태가 바뀔 때만 기록합니다.
- 토픽 이름은 상수나 설정으로 한곳에 모읍니다.
