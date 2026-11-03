/**
 * 백엔드 오류 코드. ProblemDetail의 확장 필드 `code`로 온다.
 *
 * 백엔드 `common/error/ErrorCode.java`와 같은 값을 유지한다.
 */
export type ErrorCode =
  | "INVALID_REQUEST"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "INTERNAL_SERVER_ERROR";

/**
 * RFC 9457 오류 응답에 백엔드 확장 필드 `code`를 더한 형태.
 *
 * 본문이 JSON이 아니어도 `status`는 항상 채운다.
 */
export type ProblemDetails = {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  instance?: string;
  code?: ErrorCode;
};

/** 2xx가 아닌 API 응답. 원본 오류 응답은 `problem`에 담긴다. */
export class ApiError extends Error {
  readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail ?? problem.title ?? `HTTP ${problem.status}`);
    this.name = "ApiError";
    this.problem = problem;
  }
}

/**
 * 오류가 특정 백엔드 오류 코드의 `ApiError`인지 확인한다.
 *
 * @example
 * if (isApiErrorCode(query.error, "NOT_FOUND")) {
 *   return <EmptyState message="데이터가 없습니다." />;
 * }
 */
export function isApiErrorCode(error: unknown, code: ErrorCode): boolean {
  return error instanceof ApiError && error.problem.code === code;
}

/**
 * API 기본 주소. 빈 문자열은 정상 값이다(같은 주소의 `/api`).
 * 아예 없을 때만 시작 시 바로 실패시킨다.
 */
const baseUrl = import.meta.env.VITE_API_BASE_URL;
if (baseUrl === undefined) {
  throw new Error(
    "VITE_API_BASE_URL이 설정되지 않았습니다. .env.example을 참고하세요.",
  );
}

type SendMethod = "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * API 기본 주소를 붙인 전체 주소. REST와 SSE(`/api/stream`)가 같은 기본 주소를 쓴다.
 *
 * @param path `/api`로 시작하는 경로
 */
export function apiUrl(path: string): string {
  return `${baseUrl}${path}`;
}

/**
 * 조회 요청을 보내고 응답 본문을 JSON으로 읽는다.
 *
 * @param path `/api`로 시작하는 경로. 쿼리 문자열을 포함할 수 있다.
 * @param signal 요청 취소용. TanStack Query의 `queryFn` 인자를 그대로 넘긴다.
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export async function apiGet<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await request(path, { method: "GET", signal });
  return (await response.json()) as T;
}

/**
 * 쓰기 요청을 보낸다. `body`가 있으면 JSON으로 보낸다.
 *
 * @param method HTTP 메서드
 * @param path `/api`로 시작하는 경로
 * @param body 요청 본문. 없으면 본문 없이 보낸다.
 * @returns 응답 본문. 본문이 없는 응답(204)이면 `null`
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export async function apiSend<T>(
  method: SendMethod,
  path: string,
  body?: unknown,
): Promise<T | null> {
  const response = await request(path, {
    method,
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) {
    return null;
  }
  return (await response.json()) as T;
}

/**
 * 모든 요청의 공통 경로. 2xx가 아니면 오류 응답을 `ProblemDetails`로 읽어 `ApiError`를 던진다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
async function request(path: string, init: RequestInit): Promise<Response> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: { Accept: "application/json", ...init.headers },
  });
  if (!response.ok) {
    throw new ApiError(await readProblem(response));
  }
  return response;
}

/** 오류 응답 본문을 `ProblemDetails`로 읽는다. JSON이 아니면 `status`만 남긴다. */
async function readProblem(response: Response): Promise<ProblemDetails> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null) {
      return { ...(body as Partial<ProblemDetails>), status: response.status };
    }
  } catch {
    // nginx의 502 같은 HTML 응답. 아래에서 status만 남긴다.
  }
  return { status: response.status, title: response.statusText || undefined };
}
