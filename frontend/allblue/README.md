# ALL Blue Frontend

ALL Blue 모니터링 대시보드 프론트엔드입니다.

- React 19, TypeScript 6, Vite 8
- 패키지 매니저: pnpm
- 린트: ESLint 10 (typescript-eslint, react-hooks, react-refresh)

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
- 백엔드 API와 MQTT 브로커가 필요하면 `backend/allblue`에서 먼저 실행하세요. 실행 방법은 [백엔드 README](../../backend/allblue/README.md)를 참고하세요.

### 빌드 및 미리보기

```bash
pnpm build     # 타입 검사 후 dist/에 빌드
pnpm preview   # 빌드 결과를 로컬에서 확인
```

## 환경 변수

`VITE_` 접두사가 붙은 변수만 클라이언트 코드(`import.meta.env`)에서 읽을 수 있습니다.
이 값들은 빌드 결과물에 그대로 포함되므로, 비밀 값(토큰, 비밀번호 등)은 넣지 않습니다.

| 변수 | 설명 | 로컬 기본값 |
|---|---|---|
| `VITE_API_BASE_URL` | 백엔드 API 주소 | `http://localhost:8080` |
| `VITE_MQTT_WS_URL` | MQTT 브로커 WebSocket 주소 | `ws://localhost:9001` |

- 로컬 값은 `.env.local`에 둡니다. `.env`, `.env.*`는 gitignore 대상이고, `.env.example`만 커밋합니다.
- 변수를 추가하면 `.env.example`과 이 표를 함께 갱신하세요.

## 파일 트리

```
frontend/allblue
├── index.html            # 진입 HTML
├── package.json          # 의존성, 스크립트
├── pnpm-lock.yaml
├── vite.config.ts        # Vite 설정
├── eslint.config.js      # ESLint 설정
├── tsconfig.json         # TypeScript 프로젝트 참조 (app, node)
├── tsconfig.app.json     # src/ 대상 설정
├── tsconfig.node.json    # vite.config.ts 대상 설정
├── .env.example          # 환경 변수 목록 (커밋 대상)
├── .env.local            # 로컬 환경 변수 (gitignore)
├── .editorconfig         # 에디터 공통 포맷
├── .gitattributes        # 줄바꿈 규칙
├── public/               # 빌드 시 그대로 복사되는 정적 파일
└── src
    ├── main.tsx          # 엔트리 포인트
    ├── App.tsx
    ├── index.css
    ├── App.css
    └── assets/           # import해서 쓰는 정적 리소스
```

## 스크립트

| 스크립트 | 설명 |
|---|---|
| `pnpm dev` | 개발 서버 실행 (HMR) |
| `pnpm build` | `tsc -b`로 타입 검사 후 `dist/`에 프로덕션 빌드 |
| `pnpm lint` | ESLint 검사 |
| `pnpm preview` | 빌드 결과 로컬 미리보기 |

- 커밋이나 MR 전에 `pnpm lint`와 `pnpm build`가 통과하는지 확인하세요.
