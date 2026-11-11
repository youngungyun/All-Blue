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

| 변수                            | 설명                                                | 로컬 기본값             |
| ------------------------------- | --------------------------------------------------- | ----------------------- |
| `VITE_API_BASE_URL`             | 백엔드 API 주소 (REST `/api/**`, SSE `/api/stream`) | 빈 값                   |
| `VITE_MEDIA_BASE_URL`           | 카메라 영상 미디어 서버 주소 (WebRTC/WHEP)          | `http://localhost:8889` |
| `VITE_MEDIA_FRONT_STREAM_PATH`  | 전방 카메라 스트림 경로                             | 빈 값(`robot-front`)    |
| `VITE_MEDIA_BOTTOM_STREAM_PATH` | 하단 카메라 스트림 경로                             | 빈 값(`robot-bottom`)   |

- 서버(develop, main)의 값은 Jenkins Credentials의 Secret file로 주입하며 빌드할 때 `.env.production.local`로 복사됩니다.
  - `VITE_API_BASE_URL`은 비워 둡니다. nginx가 같은 주소의 `/api`를 백엔드로 넘깁니다.
  - `VITE_MEDIA_BASE_URL`은 `https://all-blue.duckdns.org`입니다. 대시보드가 HTTPS라서 미디어 서버도 HTTPS여야 합니다.
  - `VITE_MEDIA_FRONT_STREAM_PATH`, `VITE_MEDIA_BOTTOM_STREAM_PATH`는 main이 비워 둡니다(`robot-front`, `robot-bottom`). develop은 테스트 영상 경로로 바꿉니다. 같은 미디어 서버에서 경로로 나눕니다.
  - 예전 `VITE_MEDIA_STREAM_PATH`는 더 이상 읽지 않습니다. 서버 Secret file에 있다면 위 두 변수로 바꿔야 합니다.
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

| 스크립트              | 설명                                                                          |
| --------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev`            | 개발 서버 실행 (HMR)                                                          |
| `pnpm build`          | `tsc -b`로 타입 검사 후 `dist/`에 프로덕션 빌드                               |
| `pnpm typecheck`      | 타입 검사만 (`tsc -b`)                                                        |
| `pnpm lint`           | ESLint 검사                                                                   |
| `pnpm format`         | Prettier로 전체 포맷                                                          |
| `pnpm format:check`   | 포맷 검사만                                                                   |
| `pnpm test`           | Vitest 한 번 실행                                                             |
| `pnpm test:watch`     | Vitest 감시 모드                                                              |
| `pnpm test:coverage`  | 테스트 + 커버리지 (라인 50% 미만이면 실패, 리포트 `coverage/index.html`)      |
| `pnpm preview`        | 빌드 결과 로컬 미리보기                                                       |
| `pnpm lighthouse`     | 빌드 후 Lighthouse 측정, 리포트 `reports/lighthouse.html`                     |
| `pnpm lighthouse:win` | Windows(PowerShell)용 `pnpm lighthouse`, 같은 리포트를 만듭니다               |
| `pnpm analyze`        | 번들 분석 리포트 `reports/bundle.html`(treemap), `reports/bundle.json`        |
| `pnpm perf:measure`   | Lighthouse 5회 중앙값과 번들 크기를 `reports/perf/<라벨>.json`으로 저장       |
| `pnpm perf:compare`   | 두 측정 결과를 비교, 절차는 [성능 측정 절차](docs/performance-measurement.md) |

- 커밋이나 MR 전에 `pnpm lint`, `pnpm format:check`, `pnpm test:coverage`, `pnpm build`가 통과하는지 확인하세요.

### 카메라 테스트 영상 송출

로봇 없이 카메라 카드를 확인할 때 테스트 영상을 로컬 MediaMTX에 보냅니다. 전방(`robot-front`)과 하단(`robot-bottom`) 두 경로로 동시에 송출하므로, 카드의 카메라 선택 버튼도 함께 확인할 수 있습니다. `ffmpeg`와 로컬 MediaMTX(`backend/allblue`에서 `docker compose up -d`)가 필요합니다.

```bash
# macOS, Linux
./scripts/test-stream.sh [전방 영상 파일] [하단 영상 파일]
```

```powershell
# Windows (PowerShell)
.\scripts\test-stream.ps1 [-File <전방 영상 파일>] [-BottomFile <하단 영상 파일>]
```

- 종료는 `Ctrl+C`입니다. 송출이 끊기면 카메라별로 3초 뒤 다시 보냅니다.
- 두 카메라는 서로 다른 영상을 보내 화면만 보고도 구분할 수 있습니다.
  - 영상 파일을 주지 않으면 ffmpeg 테스트 패턴을 보냅니다. 전방은 `testsrc2`(움직이는 패턴), 하단은 `smptehdbars`(컬러 바)이고, `FRONT_PATTERN`, `BOTTOM_PATTERN`(둘 다 같게는 `PATTERN`)으로 바꿉니다.
  - 영상 파일을 하나만 주면 하단은 같은 파일을 흑백으로 바꿔 보냅니다.
- 영상 왼쪽 위에 카메라 이름(`FRONT` 파란 상자 / `BOTTOM` 주황 상자), 송출 시각, 프레임 번호가 찍혀서 지연을 대략 볼 수 있습니다.
- 해상도·프레임·비트레이트는 환경 변수 `SIZE`(1280x720), `FPS`(30), `BITRATE`(2M)로, 송출 주소는 `FRONT_RTSP_URL`(`rtsp://127.0.0.1:8554/robot-front`)과 `BOTTOM_RTSP_URL`(`rtsp://127.0.0.1:8554/robot-bottom`)로 바꿉니다.
- Windows에서 PowerShell 창이 강제로 닫히면 ffmpeg가 남을 수 있습니다. 작업 관리자에서 `ffmpeg`를 종료하세요.
- 송출을 멈추면 대시보드가 2초 뒤 "영상 정지", 10초 뒤 연결 실패로 바뀌는 것도 확인할 수 있습니다.

### 시연용 목 데이터 화면

시연 중 로봇이 동작하지 않을 때 `/admin/mock`(사이드바 메뉴에는 없음)에서 로봇 대신 데이터를 흘려 보냅니다.

- 수거 간격(빠르게 10초 / 보통 30초 / 느리게 1분)을 고르고 "목 데이터 시작"을 누릅니다. 같은 버튼을 다시 누르면 멈춥니다. 간격은 멈춘 동안만 바꿀 수 있습니다(생성 중에는 잠김).
- 시작한 뒤 다른 화면(메인, 통계)으로 가도 서버에서 계속 만들어집니다. 멈추거나 30분이 지나면 끝납니다.
- "실시간 수신 신호"는 SSE로 받은 이벤트를 심전도처럼 그립니다. heartbeat(1초), 로봇 상태(0.5초), 수거 기록을 줄마다 따로 그리고, 연결 상태 변경은 모든 줄을 가로지르는 점선으로 표시합니다.
- heartbeat는 이 화면을 위해 SSE에 더한 `heartbeat` 이벤트(`{"received_at": ...}`)로 받습니다. 통신 명세에는 아직 없습니다.

## 성능 측정 (Lighthouse)

[Lighthouse](https://developer.chrome.com/docs/lighthouse)로 빌드 결과의 성능, 접근성, 권장사항, SEO 점수를 측정합니다. 로컬에서 확인하는 용도이고 CI에서는 돌리지 않습니다.

### 사전 준비

- Chrome이 설치되어 있어야 합니다. Lighthouse가 설치된 Chrome을 실행해 측정합니다.
- 인터넷 연결이 필요합니다. `pnpm dlx`가 실행할 때마다 `lighthouse@12.6.1`을 내려받으며, 프로젝트 의존성에는 들어 있지 않습니다.

### 실행 방법

```bash
pnpm lighthouse
```

- 약 1분 걸립니다. 순서는 아래와 같습니다.
  1. `VITE_API_BASE_URL`을 빈 값으로 두고 프로덕션 빌드(`dist/`)
  2. `vite preview`를 `4173` 포트로 실행
  3. `http://localhost:4173`을 Lighthouse로 측정
  4. preview 서버 종료
- 결과는 `reports/lighthouse.html`입니다(gitignore 대상). 브라우저로 열어 점수와 개선 항목을 확인합니다.
- 점수는 같은 컴퓨터에서 변경 전후를 비교하는 용도로 봅니다. 컴퓨터 성능과 그때의 부하에 따라 조금씩 달라집니다. 기본 설정이 모바일 에뮬레이션과 네트워크·CPU 스로틀링이라 로컬에서도 느리게 나옵니다.

### Windows

`pnpm lighthouse` 스크립트는 macOS, Linux의 셸 문법으로 쓰여 있습니다. Windows에서는 PowerShell용 스크립트를 씁니다.

```powershell
pnpm lighthouse:win
```

- `scripts/lighthouse.ps1`이 `pnpm lighthouse`와 같은 순서(빌드, preview, 측정, preview 종료)로 실행하고 `reports/lighthouse.html`을 만듭니다. `.env.local`은 필요 없습니다.
- Windows에서는 `$env:VITE_API_BASE_URL = ""`가 변수를 지워 버려서, 스크립트가 프로세스 시작 정보로 빈 값을 넘깁니다.
- Windows PowerShell 5.1과 PowerShell 7 모두에서 동작합니다.

Git Bash나 WSL에서는 `pnpm lighthouse`도 그대로 쓸 수 있습니다.

### 주의할 점

- **`VITE_API_BASE_URL`이 없으면 측정이 실패합니다.** `src/api/client.ts`가 값이 없을 때 앱 시작 시 오류를 던져 빈 화면이 되고, Lighthouse가 `NO_FCP`(화면이 그려지지 않음) 오류를 냅니다. 스크립트는 빈 값(`VITE_API_BASE_URL=`)으로 빌드해서 이를 피합니다. 빈 값은 정상 값입니다.
- preview 서버에는 백엔드가 없어서 `/api` 요청은 실패합니다. 화면 렌더링과 번들 기준의 측정입니다.
- `4173` 포트를 다른 프로세스가 쓰고 있으면 preview가 뜨지 않아 스크립트가 멈춥니다. `Ctrl+C`로 끊고 포트를 쓰는 프로세스를 종료한 뒤 다시 실행합니다.
- macOS에서 처음 실행하면 "Visual Studio Code(또는 터미널)가 다른 앱의 데이터에 접근하려고 합니다" 같은 권한 알림이 뜰 수 있습니다. 허용해야 측정이 진행됩니다.

## Claude Code

이 폴더(`frontend/allblue`)에서 Claude Code를 실행해야 `.claude/settings.json`의 권한과 훅이 적용됩니다. 스킬(`/implement`, `/full-test`, `/review-code`, `/mr`)과 작업 규칙은 [CLAUDE.md](CLAUDE.md)를 참고하세요.
