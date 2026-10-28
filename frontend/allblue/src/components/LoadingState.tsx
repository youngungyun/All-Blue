type LoadingStatePros = {
  /**
   * 표시할 문구. 기본값 `"불러오는 중..."`
   */
  label?: string;
};

/**
 * 데이터를 불러오는 동안 보여 주는 상태.
 */
export default function LoadingState({
  label = "불러오는 중...",
}: LoadingStatePros) {
  return (
    <p role="status" className="py-8 text-center text-body text-fg-muted">
      {label}
    </p>
  );
}
