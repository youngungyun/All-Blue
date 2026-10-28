---
name: mr
description: ALL Blue GitLab MR 초안 작성(프론트엔드). 사용자가 "MR 써줘", "MR 준비해줘", "머지 리퀘스트 만들어줘"처럼 MR 작성을 요청하면 사용한다. 현재 브랜치의 커밋과 변경을 정리하고, .claude/workspace의 최신 /full-test·/review-code 결과(없거나 오래됐으면 새로 실행)를 근거로 GitLab MR 템플릿을 채운 초안(mr-draft.md)을 만든다. push와 MR 생성은 하지 않는다.
argument-hint: "(인자 없음)"
allowed-tools: Skill, Read, Write, Grep, Glob, Bash(git status *), Bash(git diff *), Bash(git log *), Bash(git rev-parse *), Bash(git branch *), Bash(git merge-base *), Bash(date *)
---

# MR 초안 작성 (메인 에이전트)

결과 전달은 `.claude/workspace/README.md` 규칙을 따릅니다. 실행 폴더: `.claude/workspace/mr-{date +%Y%m%d-%H%M%S}/`

## 1. 브랜치 정보 → scope.md

- `git branch --show-current`에서 `<type>/S15P31C102-<번호>/<name>`을 분해합니다.
  - `develop`·`main`이거나 형식이 맞지 않으면 MR 대상 브랜치가 아니라고 알리고 멈춥니다.
- 기준: `git merge-base HEAD origin/develop`(없으면 `develop`).
- `git log --oneline <base>..HEAD`, `git diff --stat <base>..HEAD`로 커밋과 변경 파일을 모읍니다.
- 이 브랜치가 `frontend/allblue` 밖(백엔드, CAD, 루트 문서)도 바꿨으면 그 파일 목록을 따로 적고, 그쪽 검증은 이 스킬이 하지 않는다고 초안 "기타"에 남깁니다.
- `git status --porcelain`이 비어 있지 않으면, 커밋하지 않은 변경은 MR에 포함되지 않는다고 경고합니다. 계속할지 사용자에게 묻습니다.
- 커밋이 하나도 없으면 MR로 올릴 내용이 없다고 알리고 멈춥니다.
- `<실행 폴더>/scope.md`에 공통 frontmatter(`agent: mr`)와 브랜치, 이슈 키, base, 커밋 목록, 변경 파일 목록을 씁니다.

## 2. 검증 결과 확보

`.claude/workspace/`에서 가장 최근 폴더를 찾고, 그 `summary.md` frontmatter로 재사용할 수 있는지 판단합니다.

| 필요한 결과 | 찾을 폴더  | 재사용 조건                          | 조건이 안 맞으면    |
| ----------- | ---------- | ------------------------------------ | ------------------- |
| 전체 테스트 | `test-*`   | `commit` = 현재 HEAD, `dirty: false` | `/full-test` 실행   |
| 코드 리뷰   | `review-*` | `commit` = 현재 HEAD, `dirty: false` | `/review-code` 실행 |

- 같은 브랜치의 `impl-*/report.md`가 있으면 완료 조건, 화면 확인 스크린샷, 남은 일을 참고 자료로 읽습니다.
- 전체 테스트가 `실패`이거나 리뷰 결론이 `큰 수정 필요`면 초안은 만들되, 맨 위에 **"머지 전 해결 필요"** 경고와 그 항목을 적습니다.

## 3. 초안 작성 → mr-draft.md

저장소 루트의 `.gitlab/merge_request_templates/Default.md` 형식을 그대로 따릅니다. 섹션 이름과 순서를 바꾸지 않습니다.

- **제목**: `[type] S15P31C102-xx <한국어 설명>` (커밋과 변경 내용을 요약해 한 줄로)
- **관련 Jira 이슈**: `- S15P31C102-xx`. Jira 자동 종료 키워드(`Closes`, `Fixes`, `Resolves`)는 쓰지 않습니다.
- **개발 목적**: 이슈 내용이나 `report.md`/`plan.md`의 목표에서. 근거가 없으면 커밋에서 추론하고 `(확인 필요)`를 붙입니다.
- **주요 변경 사항**: 파일 나열이 아니라 화면·동작 단위로 3~6개. 새 패키지, 새 `VITE_` 환경 변수, 연동한 API·SSE 이벤트는 따로 한 줄씩.
- **테스트 및 확인**: 체크박스는 근거가 있을 때만 `[x]`로 체크합니다.
  - `변경 사항 동작 확인`: `/full-test` 통과 시 체크하고 결과를 한 줄로 덧붙입니다(테스트 N개 통과, 커버리지 NN%, ESLint·Prettier 0건, 빌드 성공, E2E N개 통과 또는 실행 불가).
  - `기존 기능에 미치는 영향 확인`: 전체 테스트 통과와 리뷰의 영향 분석이 있을 때만 체크합니다.
- **기타**: 리뷰에서 남긴 중간·낮음 항목, 새 환경 변수가 있으면 "배포 환경에 `VITE_…` 설정 필요", UI 변경이면 스크린샷 위치(`impl-*/screenshots/`)와 "GitLab MR에 스크린샷 첨부" 안내, 리뷰어가 볼 곳.

`<실행 폴더>/mr-draft.md`에 공통 frontmatter(`agent: mr`, `title: <제목>`)와 함께 저장합니다. 근거로 쓴 `test-*`, `review-*` 폴더 경로를 frontmatter `sources:`에 적습니다.

## 4. 보고

- 제목과 본문을 그대로 붙여 넣을 수 있게 코드 블록으로 보여 주고, 파일 경로를 알려 줍니다.
- push와 MR 생성은 하지 않습니다. 사용자가 할 일만 안내합니다:
  1. `git push -u origin <브랜치>`
  2. GitLab에서 Target Branch를 `develop`으로 MR 생성 후 초안 붙여 넣기 (UI 변경이면 스크린샷 첨부)
