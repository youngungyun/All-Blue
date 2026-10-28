import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./client";

const MAX_RETRIES = 2;

/**
 * 쿼리 재시도 여부. 4xx는 다시 보내도 결과가 같으므로 재시도하지 않고,
 * 5xx와 네트워크 오류만 최대 2번 재시도한다.
 *
 * @param failureCount 지금까지 실패한 횟수(첫 실패는 0)
 * @param error 마지막 실패의 오류
 */
export function shouldRetry(failtureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.problem.status < 500) {
    return false;
  }
  return failtureCount < MAX_RETRIES;
}

/** 앱에서 쓰는 QueryClient를 만든다. `main.tsx`에서 한 번만 호출한다. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        // 실시간 갱신은 SSE가 맡으므로 탭을 오갈 때마다 다시 요청하지 않는다.
        refetchOnWindowFocus: false,
        staleTime: 30_000,
      },
    },
  });
}
