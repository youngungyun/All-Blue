# AGENTS.md

ALL Blue 프론트엔드(`frontend/allblue`)에서 작업하는 AI 에이전트를 위한 참고 문서 안내입니다. 작업 규칙은 [CLAUDE.md](CLAUDE.md)를 따릅니다.

## 참고 문서

### 코드 컨벤션

- API 호출 파일 구조, 테스트 코드 구조, UI 컴포넌트(Radix UI), 날짜(date-fns), URL 상태(nuqs), 애니메이션은 [convention/CONVENTIONS.md](convention/CONVENTIONS.md)를 따릅니다.
- 컨벤션과 다르게 써야 하면 이유를 사용자에게 먼저 확인합니다.

### 통신 명세

- 서버와 대시보드 사이의 통신 명세(REST API, SSE, 오류 응답 형식)와 카메라 영상(WebRTC) 접속 정보는 `docs/communication_spec.md`를 참고합니다. 대시보드가 쓰는 절은 "서버 - 대시보드 간 API 명세서"와 "카메라 영상 실시간 스트리밍 명세서"입니다.
- 대시보드는 MQTT 브로커에 직접 연결하지 않습니다. 로봇 데이터는 모두 백엔드의 REST API와 SSE(`/api/stream`)로 받습니다.
- 엔드포인트, 파라미터, 필드 이름, 타입, nullable, 시간 형식은 명세서와 똑같이 맞춥니다. 명세에 없는 필드나 엔드포인트를 임의로 만들지 않습니다.
- 명세서가 없거나, 내용이 비어 있거나, 코드·백엔드 응답과 맞지 않으면 추측해서 구현하지 말고 사용자에게 확인합니다.
- 같은 명세가 `backend/allblue/docs/communication_spec.md`에도 있습니다. 두 파일이 다르면 사용자에게 알립니다.

### 기획·화면

- 기획서와 화면 목업은 저장소 루트의 `docs/프로젝트 기획서.pdf`, `docs/프로젝트 목업.pdf`입니다. 화면 구성은 목업을, 동작은 통신 명세를 기준으로 합니다.
- 사용자가 Figma 링크를 주면 그 디자인을 화면 기준으로 삼습니다.
