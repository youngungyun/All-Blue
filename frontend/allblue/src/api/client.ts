// RFC 9457 오류 응답. 본문이 JSON이 아니어도 status는 항상 채운다.
export type ProblemDetails = {
  type?: string
  title?: string
  status: number
  detail?: string
  instance?: string
}

export class ApiError extends Error {
  readonly problem: ProblemDetails

  constructor(problem: ProblemDetails) {
    super(problem.detail ?? problem.title ?? `HTTP ${problem.status}`)
    this.name = 'ApiError'
    this.problem = problem
  }
}

// 빈 문자열은 정상 값이다(같은 주소의 /api). 아예 없을 때만 시작 시 바로 실패시킨다.
const baseUrl = import.meta.env.VITE_API_BASE_URL
if (baseUrl === undefined) {
  throw new Error(
    'VITE_API_BASE_URL이 설정되지 않았습니다. .env.example을 참고하세요.',
  )
}

export async function apiGet<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) {
    throw new ApiError(await readProblem(response))
  }
  return (await response.json()) as T
}

async function readProblem(response: Response): Promise<ProblemDetails> {
  try {
    const body: unknown = await response.json()
    if (typeof body === 'object' && body !== null) {
      return { ...(body as Partial<ProblemDetails>), status: response.status }
    }
  } catch {
    // nginx의 502 같은 HTML 응답. 아래에서 status만 남긴다.
  }
  return { status: response.status, title: response.statusText || undefined }
}
