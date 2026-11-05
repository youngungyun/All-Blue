import type {
  UseInfiniteQueryResult,
  UseQueryResult,
} from "@tanstack/react-query";
import type { ReactNode } from "react";
import ErrorState from "./ErrorState";
import LoadingState from "./LoadingState";

type QueryBoundaryProps<TData> = {
  /** 화면이 기다리는 쿼리. `useQuery`와 `useInfiniteQuery` 결과를 모두 받는다. */
  query: UseQueryResult<TData, Error> | UseInfiniteQueryResult<TData, Error>;
  /** 첫 응답을 기다리는 동안 자리를 잡아 둘 스켈레톤 */
  skeleton: ReactNode;
  /** 데이터가 있을 때 그릴 화면 */
  children: (data: TData) => ReactNode;
};

/**
 * 쿼리 상태에 맞춰 로딩·오류·데이터 화면 중 하나를 보여 준다.
 *
 * - 첫 응답 전에는 `LoadingState`(스켈레톤), 실패하면 `ErrorState`(다시 시도 버튼 포함)를 보여 준다.
 * - 데이터가 비어 있는 경우의 빈 상태는 `children`이 정한다.
 */
export default function QueryBoundary<TData>({
  query,
  skeleton,
  children,
}: QueryBoundaryProps<TData>) {
  if (query.isPending) {
    return <LoadingState skeleton={skeleton} />;
  }
  if (query.isError) {
    return (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  return children(query.data);
}
