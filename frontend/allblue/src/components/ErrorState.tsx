import { ApiError } from "../api/client";

type ErrorStateProps = {
  /** 보여 줄 오류. `ApiError`면 `ProblemDetails`의 상태·제목·설명을 쓴다. */
  error: Error;
  /** 제목. 기본값 `"불러오지 못했습니다"` */
  title?: string;
  /** 있으면 "다시 시도" 버튼을 보여 준다. */
  onRetry?: () => void;
  /** 재시도 중이면 버튼을 비활성화한다. */
  retrying?: boolean;
};

/** 데이터를 불러오지 못했을 때 보여 주는 상태. 스크린 리더에 `alert`로 알린다. */
export default function ErrorState({
  error,
  title = "불러오지 못했습니다",
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-1 rounded-card border border-bad bg-bad-subtle p-4"
    >
      <p className="font-bold text-bad">{title}</p>
      <p className="text-body text-fg">{describeError(error)}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="mt-2 h-(--layout-control-height) self-start rounded-control border border-border-strong bg-surface px-3 text-body disabled:text-fg-disabled"
        >
          {retrying ? "다시 시도 중…" : "다시 시도"}
        </button>
      )}
    </div>
  );
}

/**
 * 오류를 사용자가 읽을 문구로 바꾼다.
 *
 * @returns `ApiError`면 `"HTTP 503 · Service Unavailable · 설명"` 형식, 아니면 오류 메시지
 */
function describeError(error: Error): string {
  if (error instanceof ApiError) {
    const { status, title, detail } = error.problem;
    return [`HTTP ${status}`, title, detail].filter(Boolean).join(" · ");
  }
  return error.message;
}
