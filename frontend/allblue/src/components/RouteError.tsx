import { Link } from "react-router";

/** 라우트의 `errorElement`. 렌더 중 오류나 loader가 던진 응답을 받으면 안내와 메인 이동 링크를 보여 준다. 오류 내용은 화면에 보여 주지 않는다. */
export default function RouteError() {
  return (
    <section
      role="alert"
      className="flex flex-col items-start gap-2 rounded-card border border-bad bg-bad-subtle p-4"
    >
      <h2 className="text-title font-bold text-bad">
        화면을 표시하지 못했습니다
      </h2>
      <Link
        to="/"
        className="mt-2 inline-flex h-(--layout-control-height) items-center rounded-control border border-border-strong bg-surface px-3 text-body"
      >
        메인으로 이동
      </Link>
    </section>
  );
}
