---
name: state
description: zustand store와 공용 훅을 작성하거나 수정할 때 따르는 규칙 (서버 상태와 클라이언트 상태 구분)
paths:
  - "src/stores/**"
  - "src/hooks/**"
---

# 상태 관리 규칙

## 어디에 둘까

| 상태                                         | 위치                                          |
| -------------------------------------------- | --------------------------------------------- |
| REST로 받는 서버 데이터                      | TanStack Query 캐시                           |
| SSE로 갱신되는 서버 데이터 중 쿼리가 있는 것 | 같은 쿼리 캐시에 `setQueryData`               |
| SSE `state`(0.5초 갱신 로봇 상태)            | zustand store (최신 값만)                     |
| 화면 UI 상태(선택한 탭, 필터, 패널 열림)     | 컴포넌트 `useState`, 여러 화면이 쓰면 zustand |
| URL로 공유할 만한 상태(목록 필터, 정렬)      | URL 검색 파라미터(nuqs `useQueryState`)       |

- 서버 응답을 zustand나 `useState`에 복사하지 않습니다. 같은 데이터를 두 곳에서 관리하면 어긋납니다.
- 다른 값에서 계산할 수 있는 값은 store에 저장하지 않고 selector나 렌더 중 계산으로 만듭니다.

## zustand

- store는 관심사별로 나눕니다(`useRobotStateStore`, `useUiStore`). 하나의 거대한 store를 만들지 않습니다.
- 컴포넌트는 selector로 필요한 값만 구독합니다: `useRobotStateStore((s) => s.depth)`. store 전체를 구독하지 않습니다.
- 객체·배열을 새로 만들어 반환하는 selector는 `useShallow`로 감쌉니다. 아니면 매번 리렌더됩니다.
- 상태 변경은 store 안의 action 함수로만 합니다. 컴포넌트에서 `setState`로 내부 구조를 직접 바꾸지 않습니다.
- 테스트 간에 store 상태가 남지 않도록 초기 상태로 되돌리는 방법을 둡니다.

## 공용 훅

- 이름은 `use`로 시작하고, 한 가지 일만 합니다.
- 브라우저 API(`EventSource`, `RTCPeerConnection`, 타이머, `Date.now`)를 쓰는 훅은 테스트에서 바꿀 수 있게 생성 함수나 시계를 인자·모듈로 주입할 수 있게 둡니다.
- 구독·타이머를 만드는 훅은 cleanup에서 반드시 정리합니다.
