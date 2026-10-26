# ALL Blue Frontend

ALL Blue 모니터링 대시보드 프론트엔드입니다.

- React 19, TypeScript 6, Vite 8
- TanStack Query 5, zustand 5, React Router 8, Tailwind CSS 4
- 패키지 매니저: pnpm
- 테스트: Vitest 5, Testing Library, MSW 3
- 린트·포맷: ESLint 10 (typescript-eslint, react-hooks, react-refresh), Prettier 3

## 실행 방법

### 사전 준비

- Node.js 24
- pnpm 12

### 로컬 실행

```bash
# 1. 의존성 설치
pnpm install

# 2. 환경 변수 파일 생성 (최초 1회)
cp .env.example .env.local

# 3. 개발 서버 실행
pnpm dev
```

- 개발 서버: http://localhost:5173
- 백엔드 API(REST, SSE)가 필요하면 `backend/allblue`에서 먼저 실행하세요. 실행 방법은 [백엔드 README](../../backend/allblue/README.md)를 참고하세요.

### 빌드 및 미리보기

```bash
pnpm build     # 타입 검사 후 dist/에 빌드
pnpm preview   # 빌드 결과를 로컬에서 확인
```

## 환경 변수

`VITE_` 접두사가 붙은 변수만 클라이언트 코드(`import.meta.env`)에서 읽을 수 있습니다.
이 값들은 빌드 결과물에 그대로 포함되므로, 비밀 값(토큰, 비밀번호 등)은 넣지 않습니다.

| 변수                  | 설명                                                | 로컬 기본값             |
| --------------------- | --------------------------------------------------- | ----------------------- |
| `VITE_API_BASE_URL`   | 백엔드 API 주소 (REST `/api/**`, SSE `/api/stream`) | 빈 값                   |
| `VITE_MEDIA_BASE_URL` | 카메라 영상 미디어 서버 주소 (WebRTC/WHEP)          | `http://localhost:8889` |

- 서버(develop, main)의 값은 Jenkins Credentials의 Secret file로 주입하며 빌드할 때 `.env.production.local`로 복사됩니다.
  - `VITE_API_BASE_URL`은 비워 둡니다. nginx가 같은 주소의 `/api`를 백엔드로 넘깁니다.
  - `VITE_MEDIA_BASE_URL`은 `https://all-blue.duckdns.org`입니다. 대시보드가 HTTPS라서 미디어 서버도 HTTPS여야 합니다.
- 로컬에서도 `VITE_API_BASE_URL`은 비워 둡니다. `pnpm dev`가 `/api` 요청을 `http://localhost:8080`(백엔드)으로 넘깁니다(`vite.config.ts`의 `server.proxy`). 주소를 직접 넣으면 브라우저가 CORS로 막습니다.
- 로컬 값은 `.env.local`에 둡니다. `.env`, `.env.*`는 gitignore 대상이고, `.env.example`만 커밋합니다.
- 변수를 추가하면 `.env.example`과 이 표를 함께 갱신하세요.

## 파일 트리

```
frontend/allblue
├── index.html            # 진입 HTML
├── package.json          # 의존성, 스크립트
├── pnpm-lock.yaml
├── vite.config.ts        # Vite, Tailwind, Vitest(테스트·커버리지) 설정
├── eslint.config.js      # ESLint 설정
├── .prettierrc.json      # Prettier 설정 (.prettierignore: 제외 경로)
├── tsconfig.json         # TypeScript 프로젝트 참조 (app, node)
├── tsconfig.app.json     # src/ 대상 설정
├── tsconfig.node.json    # vite.config.ts 대상 설정
├── .env.example          # 환경 변수 목록 (커밋 대상)
├── .env.local            # 로컬 환경 변수 (gitignore)
├── .editorconfig         # 에디터 공통 포맷
├── .gitattributes        # 줄바꿈 규칙
├── CLAUDE.md, AGENTS.md  # AI 에이전트 작업 규칙
├── .claude/              # Claude Code 하네스 (스킬, 서브 에이전트, 훅, 규칙)
├── docs/
│   └── communication_spec.md  # 통신 명세 (REST API, SSE, 카메라 영상)
├── public/               # 빌드 시 그대로 복사되는 정적 파일
└── src
    ├── main.tsx          # 엔트리 포인트
    ├── App.tsx
    ├── App.test.tsx      # 테스트 환경 확인용 테스트
    ├── index.css         # Tailwind 진입점
    ├── App.css
    ├── assets/           # import해서 쓰는 정적 리소스
    ├── mocks/            # MSW 핸들러(handlers.ts), 테스트 서버(server.ts)
    └── test/             # 테스트 setup
```

## 스크립트

| 스크립트             | 설명                                                                     |
| -------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`           | 개발 서버 실행 (HMR)                                                     |
| `pnpm build`         | `tsc -b`로 타입 검사 후 `dist/`에 프로덕션 빌드                          |
| `pnpm typecheck`     | 타입 검사만 (`tsc -b`)                                                   |
| `pnpm lint`          | ESLint 검사                                                              |
| `pnpm format`        | Prettier로 전체 포맷                                                     |
| `pnpm format:check`  | 포맷 검사만                                                              |
| `pnpm test`          | Vitest 한 번 실행                                                        |
| `pnpm test:watch`    | Vitest 감시 모드                                                         |
| `pnpm test:coverage` | 테스트 + 커버리지 (라인 50% 미만이면 실패, 리포트 `coverage/index.html`) |
| `pnpm preview`       | 빌드 결과 로컬 미리보기                                                  |

- 커밋이나 MR 전에 `pnpm lint`, `pnpm format:check`, `pnpm test:coverage`, `pnpm build`가 통과하는지 확인하세요.

## Claude Code

이 폴더(`frontend/allblue`)에서 Claude Code를 실행해야 `.claude/settings.json`의 권한과 훅이 적용됩니다. 스킬(`/implement`, `/full-test`, `/review-code`, `/mr`)과 작업 규칙은 [CLAUDE.md](CLAUDE.md)를 참고하세요.
