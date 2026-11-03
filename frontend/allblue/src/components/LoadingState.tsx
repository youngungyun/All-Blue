import Spinner from "./Spinner";

type LoadingStatePros = {
  /**
   * 스크린 리더가 읽을 문구. 화면에는 스피너만 보인다. 기본값 `"불러오는 중..."`
   */
  label?: string;
};

/**
 * 데이터를 불러오는 동안 보여 주는 상태. 화면에는 스피너만 돌고, 문구는 스크린 리더가 읽는다.
 */
export default function LoadingState({
  label = "불러오는 중...",
}: LoadingStatePros) {
  return (
    <div role="status" className="grid place-items-center py-8">
      <Spinner />
      <span className="sr-only">{label}</span>
    </div>
  );
}
