# .claude/workspace

에이전트와 스킬이 결과물을 주고받는 작업 폴더입니다. 이 README만 커밋하고 나머지는 `.gitignore`로 제외합니다.

## 폴더 구조

```
.claude/workspace/
└── {종류}-{YYYYMMDD-HHmmss}/      # 실행 1회 = 폴더 1개 (메인 에이전트가 만듦)
    ├── scope.md                   # 메인 → 서브: 이번 실행의 입력 (대상, 기준 커밋, 목적)
    ├── {서브 에이전트 결과}.md      # 서브 → 메인: 각 서브 에이전트의 전체 결과
    └── summary.md                 # 메인이 취합한 최종 결과 (다른 스킬이 재사용)
```

| 종류         | 만드는 스킬        | 파일                                                                                            |
| ------------ | ------------------ | ----------------------------------------------------------------------------------------------- |
| `review`     | `/review-code`     | `scope.md`, `review-design.md`, `review-performance.md`, `review-completeness.md`, `summary.md` |
| `test`       | `/full-test`       | `scope.md`, `run-tests.md`, `run-lint.md`, `run-build.md`, `summary.md`                                       |
| `impl`       | `/implement`       | `scope.md`, `plan.md`, `report.md`, (화면 확인 시) `screenshots/`                               |
| `mr`         | `/mr`              | `scope.md`, `mr-draft.md`                                                                       |
| `a11y`       | `/a11y-test`       | `scope.md`, `audit-a11y.md`, `eslint-a11y.json`, `check-a11y-browser.md`, `summary.md`          |
| `jsdoc`      | `/jsdoc-check`     | `scope.md`, `jsdoc-scan.json`, `audit-jsdoc.md`, `summary.md`                                   |
| `responsive` | `/responsive-test` | `scope.md`, `audit-responsive.md`, `check-responsive-browser.md`, `summary.md`                  |
| `harness`    | `/harness`         | `scope.md`, `plan.md`, `review-harness.md`, `report.md`, (훅 검증 시) `hook-cases/`             |
| `perf`       | `/perf-measure`    | `scope.md`, `analyze-bundle.md`, `run-lighthouse.md`, `compare.md`, `summary.md`, `doc-section.md` |

`perf`의 `compare.md`는 `scripts/perf/compare.mjs`의 출력을 그대로 저장한 것이라 공통 frontmatter가 없습니다. 다른 스킬이 읽지 않는 참고 파일입니다.

폴더 이름의 시각은 `date +%Y%m%d-%H%M%S`로 만듭니다. 이름순 정렬이 곧 시간순입니다.

## 규칙

1. **메인 → 서브**: 메인 에이전트는 서브 에이전트를 부르기 전에 `scope.md`를 쓰고, 호출 프롬프트에는 실행 폴더 경로와 결과 파일 이름만 넘깁니다. 서브 에이전트는 `scope.md`를 읽고 시작합니다.
2. **서브 → 메인**: 서브 에이전트는 전체 결과를 자기 결과 파일에 Write로 저장하고, 응답으로는 파일 경로와 한 줄 요약만 돌려줍니다. 메인 에이전트는 응답이 아니라 파일을 읽고 취합합니다.
3. **쓰기 범위**: 서브 에이전트는 Write를 자기 결과 파일에만 씁니다. 코드와 설정은 건드리지 않습니다.
4. **덮어쓰지 않기**: 다른 실행 폴더의 파일은 읽기만 합니다. 다시 실행하면 새 폴더를 만듭니다.
5. **재사용 판단**: 다른 스킬이 이전 결과(`summary.md`)를 쓰려면 frontmatter의 `commit`이 현재 `HEAD`와 같고 `dirty: false`일 때만 씁니다. 아니면 다시 실행합니다.

## 결과 파일 공통 frontmatter

```markdown
---
agent: review-design # 쓴 에이전트 또는 스킬 이름
run: review-20261023-153000 # 실행 폴더 이름
created: 2026-10-23T15:30:00+09:00
commit: acc7dd4 # git rev-parse --short HEAD
dirty: true # 커밋하지 않은 변경이 있었는지 (git status --porcelain)
status: 완료 # 완료 | 실패 | 실행 불가
---
```

`scope.md`도 같은 frontmatter를 씁니다(`agent`에는 스킬 이름).
