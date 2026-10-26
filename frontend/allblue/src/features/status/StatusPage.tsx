import { ApiError } from '../../api/client'
import { usePing } from '../../api/ping'
import { formatKstDateTime } from '../../lib/time'

// 배포 확인용 페이지. 프론트 → nginx → 백엔드 경로가 이어졌는지 보여 준다.
export function StatusPage() {
  const ping = usePing()

  return (
    <main className="mx-auto max-w-xl px-4 py-12 text-left">
      <h1 className="text-2xl font-bold">ALL Blue 서버 상태</h1>
      <p className="mt-2 text-sm">
        백엔드 <code>GET /api/ping</code> 응답을 보여 줍니다.
      </p>

      <section
        aria-label="서버 응답"
        aria-live="polite"
        className="mt-6 rounded border p-4"
      >
        {ping.isPending ? (
          <p>확인 중…</p>
        ) : ping.isError ? (
          <div role="alert">
            <p className="font-semibold">연결 실패</p>
            <p className="mt-1 text-sm">{describeError(ping.error)}</p>
          </div>
        ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="font-semibold">상태</dt>
            <dd>정상 ({ping.data.status})</dd>
            <dt className="font-semibold">서버 시각</dt>
            <dd>{formatKstDateTime(ping.data.server_time)} (KST)</dd>
          </dl>
        )}
      </section>

      <button
        type="button"
        onClick={() => void ping.refetch()}
        disabled={ping.isFetching}
        className="mt-4 rounded border px-4 py-2 disabled:opacity-50"
      >
        {ping.isFetching ? '확인 중…' : '다시 확인'}
      </button>
    </main>
  )
}

function describeError(error: Error): string {
  if (error instanceof ApiError) {
    const { status, title, detail } = error.problem
    return [`HTTP ${status}`, title, detail].filter(Boolean).join(' · ')
  }
  return error.message
}
