# GitLab 협업 컨벤션

## 1. 브랜치 규칙

브랜치 이름은 다음 형식을 따른다.

`<type>/<issue-key>/<name>`

| Type | 용도 |
|---|---|
| `feature` | 신규 기능 개발 |
| `bugfix` | 버그 수정 |
| `refactor` | 코드 구조 개선 |
| `docs` | 문서 작성 |
| `chore` | 환경 설정 및 기타 작업 |

**예시**

`feature/S15P31C102-10/motor-control`

### 주요 브랜치

- `main`: 배포 가능한 코드 관리 (Maintainer만 MR 병합)
- `develop`: 개발 기능 통합
- 작업 브랜치: `develop`에서 생성하며, 작업 완료 후 `develop`으로 MR 생성

작업 브랜치는 병합 완료 후 삭제하는 것을 원칙으로 한다.

## 2. Commit 규칙

- Commit 메시지는 변경 내용을 이해할 수 있도록 작성한다.
- Git Hook이 현재 브랜치에서 Type과 Jira Issue Key를 추출해 Commit 메시지 앞에 자동으로 추가한다.
- 개발자는 Commit 메시지에 Type과 Jira Issue Key를 직접 입력할 필요가 없다.

**입력 예시**

`git commit -m "Add motor control"`

**실제 Commit 메시지**

`[feature] S15P31C102-10 Add motor control`

### Git Hook 최초 설정

프로젝트를 Clone한 후 프로젝트 루트에서 다음 명령어를 한 번 실행한다.

`git config --local core.hooksPath .githooks`

Git Hook은 설정한 로컬 저장소에서만 작동하며, 브랜치 이름에 Jira Issue Key가 포함되어 있어야 자동으로 삽입된다.

## 3. Merge Request 규칙

- 일반 작업은 `develop`을 Target Branch로 지정한다.
- MR 제목은 `[type] <issue-key> <description>` 형식을 따른다.
- MR 작성 시 기본 템플릿을 사용하고 작업 내용과 테스트 결과를 기록한다.
- 병합 완료 후 작업 브랜치는 삭제한다.
- `develop → main` 병합은 Maintainer만 진행한다.

**MR 제목 예시**

- `[feature] S15P31C102-10 모터 제어 기능 구현`
- `[bugfix] S15P31C102-11 PWM 제어 오류 수정`
- `[refactor] S15P31C102-12 모터 드라이버 구조 개선`
- `[docs] S15P31C102-13 API 명세서 작성`
- `[chore] S15P31C102-14 개발 환경 설정`

## 4. Jira 이슈 관리

- 개발 작업은 Jira Story를 기준으로 관리한다.
- `develop`에 MR이 병합되고 작업이 완료되면 Jira Story를 수동으로 완료 처리한다.
- `Closes`, `Fixes`, `Resolves` 등 자동 종료 키워드는 사용하지 않는다.

## 5. 협업 시 주의 사항

- `main`, `develop`에는 직접 Push하지 않고 MR을 통해 변경 사항을 반영한다.
- MR 생성 시 Target Branch를 반드시 확인한다.
- 불필요한 디버깅 코드와 임시 테스트 파일은 병합 전에 제거한다.
- 작업 브랜치는 최신 `develop`을 기준으로 생성한다.
- 충돌이 발생하면 관련 팀원과 확인한 뒤 해결한다.