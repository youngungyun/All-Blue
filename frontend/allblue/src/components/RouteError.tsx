import { Link } from "react-router";

type RouteErrorProps = {
  /** 새로고침 버튼을 누르면 부른다. 기본값은 페이지 새로고침. 테스트에서 바꾼다. */
  onReload?: () => void;
};

/** 공통 버튼 모양 */
const ACTION_CLASS =
  "inline-flex h-(--layout-control-height) items-center rounded-control border border-border-strong bg-surface px-3 text-body";

/**
 * 라우트의 `errorElement`. 렌더 중 오류나 loader가 던진 응답을 받으면 안내와 복구 방법을 보여 준다. 오류 내용은 화면에 보여 주지 않는다.
 *
 * 배포 전에 열어 둔 탭은 지워진 화면 코드(청크)를 불러오지 못할 수 있다. 실패한 지연 로딩은 다시 시도되지 않아
 * 메인으로 이동해도 풀리지 않으므로 새로고침 버튼을 함께 둔다.
 */
export default function RouteError({
  onReload = () => window.location.reload(),
}: RouteErrorProps) {
  return (
    <section
      role="alert"
      className="flex flex-col items-start gap-2 rounded-card border border-bad bg-bad-subtle p-4"
    >
      <h2 className="text-title font-bold text-bad">
        화면을 표시하지 못했습니다
      </h2>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onReload}
          className={`${ACTION_CLASS} cursor-pointer`}
        >
          새로고침
        </button>
        <Link to="/" className={ACTION_CLASS}>
          메인으로 이동
        </Link>
      </div>
    </section>
  );
}
