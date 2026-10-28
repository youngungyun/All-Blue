import { isRouteErrorResponse, Link, useRouteError } from "react-router";

/** 라우트의 `errorElement`. 렌더 중 오류나 loader가 던진 응답을 보여 준다. */
export default function RouteError() {
  const error = useRouteError();

  return (
    <section
      role="alert"
      className="flex flex-col items-start gap-2 rounded-card border border-bad bg-bad-subtle p-4"
    >
      <h2 className="text-title font-bold text-bad">
        화면을 표시하지 못했습니다
      </h2>
      <p className="text-body text-fg">{describeRouteError(error)}</p>
      <Link
        to="/"
        className="mt-2 inline-flex h-(--layout-control-height) items-center rounded-control border border-border-strong bg-surface px-3 text-body"
      >
        메인으로 이동
      </Link>
    </section>
  );
}

/** 라우트 오류를 사용자가 읽을 문구로 바꾼다. */
function describeRouteError(error: unknown): string {
  if (isRouteErrorResponse(error)) {
    return [`HTTP ${error.status}`, error.statusText].filter(Boolean).join(" ");
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "알 수 없는 오류가 발생했습니다.";
}
