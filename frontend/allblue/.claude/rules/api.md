---
name: api
description: REST API 클라이언트, 응답 타입, TanStack Query 훅, MSW 핸들러를 작성하거나 수정할 때 따르는 규칙
paths:
  - "src/api/**"
  - "src/mocks/**"
---

# API·Query 규칙

## 명세가 기준

- 엔드포인트, 쿼리 파라미터, 응답 필드는 `docs/communication_spec.md`의 "서버 - 대시보드 간 API 명세서"와 똑같이 맞춥니다. 명세에 없는 필드·파라미터를 쓰거나 만들지 않습니다.
- 명세와 실제 백엔드 응답이 다르거나 명세가 비어 있으면 추측해서 맞추지 말고 사용자에게 확인합니다.
- 응답 타입은 명세의 필드 이름(snake_case) 그대로 `src/api`에 둡니다. 화면에 맞게 바꿔야 하면 변환 함수 하나에서 합니다. 변환을 컴포넌트마다 하지 않습니다.
- nullable 필드는 타입에 `| null`로 드러냅니다: `depth_m`, `angle`, `next_cursor`, `segments[].end`, 히트맵 `counts[]` 원소.
- 문자열 enum은 유니온 타입으로 한곳에 둡니다: `species`(`starfish`|`sea_urchin`), 연결 `state`(`normal`|`delayed`|`disconnected`, 타임라인은 `unknown` 추가), `range`(`7d`|`30d`).

## 요청

- 기본 주소는 `import.meta.env.VITE_API_BASE_URL`에서 읽습니다. 하드코딩하지 않고, 값이 없으면 시작 시 바로 오류가 나게 합니다.
- 요청 함수는 `src/api`의 공용 클라이언트 하나를 거칩니다. 컴포넌트에서 `fetch`를 직접 부르지 않습니다.
- `response.ok`가 아니면 RFC 9457 `ProblemDetails`(`type`, `title`, `status`, `detail`, `instance`)로 파싱해 오류를 던집니다. 본문이 JSON이 아니어도 `status`는 남깁니다.
- 시각 파라미터(`from`, `to`)는 ISO 8601 오프셋 문자열로 보냅니다. 에포크 밀리초를 쓰지 않습니다.
- CSV 내보내기(`/api/collections/export`)는 JSON 클라이언트를 거치지 않고 다운로드 링크나 `blob`으로 처리합니다.

## TanStack Query

- query key는 `src/api`의 key 팩토리 한곳에서 만듭니다(예: `collectionKeys.list(params)`). 문자열 배열을 여기저기서 직접 쓰지 않습니다.
- "진입 시 한 번만 호출, 이후 SSE로 갱신"인 API(`/api/connections/current`, `/api/robots/state`)는 `refetchInterval`로 폴링하지 않습니다. SSE 이벤트로 캐시를 갱신합니다(`queryClient.setQueryData`).
- 수거 기록 목록은 `useInfiniteQuery`로 `next_cursor`를 그대로 넘깁니다. 커서를 해석하지 않습니다. 정렬·필터가 바뀌면 key가 바뀌어 첫 페이지부터 다시 받게 합니다.
- SSE `collection` 이벤트가 무효화할 쿼리(요약, 목록, 추이, 히트맵)는 한곳에 정의합니다. 목록은 무효화 전에 이벤트를 캐시에 먼저 넣습니다(`insertCollectionIntoLists`, `realtime.md` 참고).

## MSW 핸들러

- `src/mocks/handlers.ts`의 기본 핸들러는 명세의 예시 응답과 같은 형태를 돌려줍니다. 테스트별 응답은 테스트 안에서 `server.use(...)`로 덮어씁니다.
- MSW 3 API를 씁니다: `import { http, HttpResponse } from 'msw/http'`, SSE는 `msw/sse`, 처리되지 않은 요청 옵션은 `onUnhandledFrame`.
- 핸들러 URL은 `VITE_API_BASE_URL` 기준 경로와 맞춥니다.
