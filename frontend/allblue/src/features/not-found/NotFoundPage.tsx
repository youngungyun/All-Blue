import { Link } from "react-router";

export default function NotFoundPage() {
  return (
    <section className="flex flex-col items-center gap-4 rounded-card border border-border bg-surface p-8 text-center">
      <p className="text-body text-fg-muted">
        주소가 바뀌었거나 없는 페이지입니다.
      </p>
      <Link
        to="/"
        className="inline-flex h-(--layout-control-height) items-center rounded-control bg-inverse px-3 text-body font-medium text-inverse-fg"
      >
        메인으로 이동
      </Link>
    </section>
  );
}
