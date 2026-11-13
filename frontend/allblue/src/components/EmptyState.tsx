type EmptyStateProps = {
  /**
   * 표시할 문구. 예: `"수거 기록이 없습니다."`
   */
  message: string;
};

/**
 * 데이터가 비어있을 때 보여주는 상태
 */
export default function EmptyState({ message }: EmptyStateProps) {
  return <p className="py-8 text-center text-body text-fg-muted">{message}</p>;
}
