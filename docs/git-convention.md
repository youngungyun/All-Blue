# GitLab 협업 컨벤션

## 브랜치 규칙

- `main`: 배포 가능한 코드 관리 (Maintainer만 MR 병합)
- `develop`: 개발 기능 통합
- `feature/<issue-key>/<name>`: 신규 기능 개발
- `bugfix/<issue-key>/<name>`: 버그 수정
- `docs/<issue-key>/<name>`: 문서 작성

## Commit 규칙

- Commit 메시지는 작업 내용을 이해할 수 있도록 작성한다.
- Jira Issue Key는 필수가 아니다.
- 예: `Docs: Add Git convention`

## Merge Request 규칙

- 일반 작업은 `develop`으로 MR을 생성한다.
- MR 제목에 Jira Issue Key를 포함한다.
- 예: `S15P31C102-3 Docs: Git 컨벤션 수립`
- MR에는 주요 작업 내용과 검증 결과를 작성한다.
- `develop → main` 병합은 Maintainer가 진행한다.

## Jira 이슈 관리

- 브랜치와 MR은 Story 또는 Task의 Jira Issue Key를 사용한다.
- `develop`에 MR이 병합되고 작업이 완료되면 Jira 이슈를 수동으로 완료 처리한다.
- 초기 운영에서는 `Closes` 자동 종료 키워드를 사용하지 않는다...