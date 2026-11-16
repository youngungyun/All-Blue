---
name: realtime
description: SSE(EventSource) 실시간 수신과 WebRTC(WHEP) 카메라 영상 코드를 작성하거나 수정할 때 따르는 규칙
paths:
  - "src/realtime/**"
  - "src/**/*Sse*"
  - "src/**/*Stream*"
  - "src/**/*Video*"
---

# 실시간(SSE·영상) 규칙

## SSE 연결

- 연결은 `GET {VITE_API_BASE_URL}/api/stream` 하나뿐입니다. 명세상 브라우저당 1개이므로, 앱 최상단의 한 곳(provider 또는 모듈 단일 인스턴스)에서만 `EventSource`를 만들고, 화면은 그 결과를 구독합니다. 컴포넌트마다 연결하지 않습니다.
- React StrictMode는 개발 중 effect를 두 번 실행합니다. effect cleanup에서 `close()`해서 연결이 2개 남지 않게 합니다.
- 서버가 `retry: 3000`을 보내므로 브라우저 자동 재연결을 그대로 씁니다. `Last-Event-ID`는 쓰지 않으므로 끊긴 동안 놓친 데이터는 재연결(`onopen`) 후 관련 쿼리를 무효화해 REST로 다시 맞춥니다.
- 이벤트는 `addEventListener('state' | 'connection' | 'collection' | 'ping', ...)`로 받습니다. `onmessage`는 이름 없는 이벤트만 받으므로 쓰지 않습니다.
- `data`는 `JSON.parse` 후 명세 타입으로 검증합니다. 형식이 틀린 이벤트는 버리고 `console.warn`으로 이벤트 이름과 함께 남깁니다. 한 이벤트의 실패가 수신 전체를 멈추면 안 됩니다.

## 이벤트별 처리

- `state`(0.5초): 최신 값만 유지합니다. 0.5초마다 트리 전체가 리렌더되지 않게 store selector로 필요한 컴포넌트만 구독합니다. 차트처럼 갱신이 무거운 곳은 표시 빈도를 따로 낮춥니다. "가장 최근 값"은 수신 순서가 아니라 `ts`로 판단합니다(늦게 온 이벤트로 덮어쓰지 않기).
- `connection`: 연결 상태 쿼리 캐시를 `setQueryData`로 갱신합니다.
- `collection`: 요약·목록·추이·히트맵 쿼리를 무효화합니다. 무효화 대상은 `src/api`에 한곳으로 정의된 것을 씁니다.
  - 예외: 목록은 REST를 다시 받아야 새 줄이 보여 토스트보다 늦으므로, 무효화 **전에** `insertCollectionIntoLists`로 받아 둔 최신순 목록 첫 페이지에 이벤트를 먼저 넣습니다(조건에 맞을 때만). 다시 받은 결과가 이를 덮어 맞춥니다.
- `ping`(2초): 서버 연결 확인용입니다. 일정 시간(예: 3회, 6초) 동안 ping이 없으면 "서버 연결 끊김"을 표시합니다. 로봇 연결 상태(`connection`)와 서버 연결 상태를 구분해서 보여 줍니다.

## 카메라 영상 (WebRTC, WHEP)

- 미디어 서버 주소는 `import.meta.env.VITE_MEDIA_BASE_URL`, 스트림 경로는 전방 카메라가 `robot-front`, 하단 카메라가 `robot-bottom`입니다(`VITE_MEDIA_FRONT_STREAM_PATH`, `VITE_MEDIA_BOTTOM_STREAM_PATH`로 바꿀 수 있음). 하드코딩하지 않고 `robotCamWhepUrl`로 만듭니다. 연결은 선택한 카메라 하나만 유지합니다.
- 브라우저는 재생(read)만 합니다. 송출(RTSP) 계정·주소를 프론트 코드에 두지 않습니다.
- 화면에서 영상 컴포넌트가 사라지면 `RTCPeerConnection.close()`와 트랙 `stop()`으로 정리합니다.
- 연결 실패, 끊김, 재연결 중 상태를 화면에 보여 줍니다. 무한 재시도는 간격을 두고 합니다.

## 테스트

- jsdom에는 `EventSource`, `RTCPeerConnection`이 없습니다. 연결 생성부를 주입 가능하게 두고 테스트에서 가짜 구현으로 바꾸거나, SSE는 MSW `msw/sse`로 모킹합니다.
- 꼭 다룰 경우: 형식이 틀린 이벤트 무시, 늦게 도착한 `state` 무시, ping 끊김 표시, 언마운트 시 `close()` 호출, 재연결 후 쿼리 무효화.
