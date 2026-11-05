---
name: perf-measure
description: ALL Blue 프론트엔드 로딩 성능과 번들 크기를 로컬에서 측정하고 전후를 비교한다. 사용자가 "성능 측정해줘", "라이트하우스 돌려줘", "번들 분석해줘", "before 측정해줘", "개선 전후 비교해줘"처럼 요청하면 사용한다. 번들 구성 분석(analyze-bundle)과 Lighthouse 측정(run-lighthouse)을 순서대로 맡기거나 결과 JSON 두 개를 비교하고, .claude/workspace에 저장된 결과를 검증·취합해 summary.md와 문서에 붙일 섹션 초안(doc-section.md)을 만든다. 단순히 pnpm lighthouse를 실행해 달라는 요청과 렌더링 성능(React Profiler)은 이 스킬이 아니다. 코드는 고치지 않고 CI, develop·main 서버에서는 실행하지 않는다.
argument-hint: "measure [<라벨>] [대상:bundle|lighthouse] [runs:N] [routes:root,/stats,/admin] | compare <이전 라벨> <이후 라벨> (라벨은 영문 소문자·숫자·하이픈)"
allowed-tools: Agent, AskUserQuestion, Read, Write, Edit(./docs/performance-measurement.md), Grep, Glob, Bash(git status *), Bash(git rev-parse *), Bash(git branch *), Bash(date *), Bash(node scripts/perf/compare.mjs *)
---

# 성능 측정 (메인 에이전트)

빌드 결과의 번들 크기와 Lighthouse 로딩 지표를 같은 조건에서 재고, 변경 전후를 비교합니다. 절차와 판단 기준은 [docs/performance-measurement.md](../../../docs/performance-measurement.md)가 기준이고 이 스킬은 그 절차를 실행합니다.
서브 에이전트는 다른 서브 에이전트를 부를 수 없으므로 이 오케스트레이션은 반드시 메인 대화에서 실행합니다. 결과 전달은 `.claude/workspace/README.md` 규칙을 따릅니다.

실행 폴더: `.claude/workspace/perf-{date +%Y%m%d-%H%M%S}/`

## 1. 인자 해석

| 모드                    | 하는 일                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `measure [<라벨>]`      | 번들 구성 분석과 Lighthouse 측정을 순서대로 실행하고 `reports/perf/<라벨>.json`을 남깁니다. |
| `compare <이전> <이후>` | 두 라벨의 결과를 비교합니다. 에이전트 없이 메인이 실행합니다.                               |

- 인자가 없으면 `AskUserQuestion`으로 모드를 묻습니다.
- 라벨은 `before`, `after-split-routes`처럼 영문 소문자·숫자·하이픈으로 씁니다.
- **입력을 먼저 검증합니다.** 라벨이 `^[a-z0-9][a-z0-9-]*$`가 아니거나 `routes:`가 `^(root|/[\w/-]*)(,(root|/[\w/-]*))*$`가 아니거나 `runs:`가 1~20의 정수가 아니면 명령을 만들지 않고 사용자에게 다시 묻습니다. 스크립트의 검증은 셸이 인자를 해석한 뒤에 돕니다. `compare`의 인자도 라벨만 받습니다(경로는 받지 않습니다). `scope.md`에는 검증을 통과한 값만 씁니다.
- `대상:`을 생략하면 `bundle`과 `lighthouse` 모두입니다. `대상:bundle`은 `analyze-bundle`만, `대상:lighthouse`는 `run-lighthouse`만 실행합니다. 라벨은 `lighthouse`가 포함될 때만 필요합니다. `대상:bundle`은 라벨 없이 부를 수 있고 `reports/perf/`를 만들지 않습니다.
- `runs:`의 기본값은 5입니다. 3 미만이면 편차를 믿을 수 없다고 먼저 알립니다. `routes:`의 기본값은 `root,/stats,/admin`입니다(루트는 `root`로 씁니다. Git Bash는 `/`로 시작하는 인자를 Windows 경로로 바꿉니다).

## 2. 사전 확인과 scope.md

1. `git rev-parse --short HEAD`, `git branch --show-current`, `git status --porcelain -- .`으로 기준 커밋, 브랜치, dirty 여부를 구합니다. 이 프로젝트 폴더만 보는 것이 `measure.mjs`의 `git.dirty` 기준과 같습니다. dirty이면 커밋하지 않은 변경이 측정에 섞인다고 기록합니다.
2. `대상`에 `lighthouse`가 있는 `measure`면 `Glob`으로 `reports/perf/<라벨>.json`이 이미 있는지 봅니다. 있으면 덮어쓰지 않고 `AskUserQuestion`으로 다른 라벨을 쓸지, 덮어쓸지 묻습니다. 사용자가 이번 요청에서 덮어쓰기를 지시했으면 다시 묻지 않습니다.
3. `measure`면 `AskUserQuestion`으로 측정하는 동안 다른 빌드, 테스트, 개발 서버, 무거운 앱을 켜지 않았는지 확인합니다. 겹치면 수치가 흔들립니다.
4. `compare`면 두 결과 파일(`reports/perf/<라벨>.json`)이 있는지 `Glob`으로 확인합니다. 없으면 멈추고 알립니다.
5. `<실행 폴더>/scope.md`에 공통 frontmatter(`agent: perf-measure`)와 다음을 씁니다. 이 Write가 실행 폴더를 만듭니다.
   ```markdown
   # 성능 측정 범위

   - 브랜치·커밋: <브랜치> @ <commit> (커밋하지 않은 변경: 있음|없음)
   - 모드와 라벨: measure <라벨> | compare <이전> <이후>
   - 대상: bundle, lighthouse
   - 조건: runs=5, routes=root,/stats,/admin (백엔드 없이 vite preview, VITE_API_BASE_URL 빈 값)
   - 빌드 생략: 아니오 (사용자가 지시했을 때만 예)
   - 덮어쓰기: 허용(`--force`를 붙임) | 허용 안 함
   - 다른 작업: 측정 중 다른 작업 없음 (사용자 확인) | 미확인
   - 주의: 코드·설정 수정 금지. 측정 중 다른 빌드·테스트 금지. 서브 에이전트를 병렬로 부르지 않음.
   ```

## 3. 모드별 실행

`measure`는 서브 에이전트를 **병렬로 부르지 않습니다.** 둘 다 `dist/`를 새로 빌드하고, Lighthouse는 다른 CPU 작업이 겹치면 수치가 흔들립니다. 프롬프트는 다음만 넣습니다.

> 실행 폴더: `.claude/workspace/perf-{시각}/`. `scope.md`를 읽고 작업한 뒤 결과를 `<결과 파일>`에 저장하세요. 코드·설정은 수정하지 마세요.

| 순서 | subagent_type    | 하는 일                                                                             | 결과 파일           |
| ---- | ---------------- | ----------------------------------------------------------------------------------- | ------------------- |
| 1    | `analyze-bundle` | `pnpm analyze`, 청크별 구성, 분할 후보, 큰 정적 자산                                | `analyze-bundle.md` |
| 2    | `run-lighthouse` | `scripts/perf/measure.mjs`로 라우트마다 Lighthouse N회, 지표 중앙값·편차, 번들 크기 | `run-lighthouse.md` |

- 첫 번째 에이전트가 끝난 뒤에 두 번째를 부릅니다.
- `대상:`으로 하나만 골랐으면 그것만 부릅니다.

`compare`는 에이전트 없이 메인이 실행합니다.

1. `node scripts/perf/compare.mjs <이전> <이후> --out <실행 폴더>/compare.md`를 실행하고 `compare.md`를 읽습니다.
2. **경고를 먼저 보고합니다.** 실행 횟수, 라우트, Chrome·Lighthouse 버전, 스로틀링, CPU가 다르면 그 비교의 Lighthouse 개선율을 개선 효과로 쓰지 않습니다. 번들 크기는 환경과 무관하므로 그대로 씁니다.
3. 판정이 `편차 이내`인 지표는 개선·악화로 쓰지 않습니다. 실행 횟수가 3 미만인 측정은 판정을 믿지 않는다고 적습니다.
4. 같은 라벨을 다시 재서 편차를 더 알고 싶으면 사용자에게 제안합니다.

## 4. 결과 읽고 검증

서브 에이전트의 응답이 아니라 **결과 파일을 읽어서** 정리합니다.

- 파일이 없거나 `status`가 `실행 불가`이면 통과로 간주하지 않고 그대로 보고합니다.
- `대상`에 `lighthouse`가 있는 `measure`는 `reports/perf/<라벨>.json`이 실제로 있는지 `Glob`으로 확인하고, `run-lighthouse.md`의 수치 2~3개(점수, LCP, JS 합계)를 JSON과 직접 대조합니다. 다르면 JSON 값을 쓰고 불일치를 보고에 적습니다. `대상:bundle`만 실행했으면 JSON이 없는 것이 정상이고 `analyze-bundle.md`만 검증합니다.
- 편차(최대−최소)가 중앙값의 20%를 넘는 지표는 흔들린다고 표시합니다. 한 번 잰 값을 개선 수치처럼 쓰지 않습니다.
- 원인은 확인한 것과 추정을 구분합니다. 번들 분할 효과는 `run-lighthouse` 전후 측정으로 확인하기 전까지 추정입니다.

## 5. summary.md와 문서에 붙일 초안

`<실행 폴더>/summary.md`에 공통 frontmatter(`agent: perf-measure`, `result: 완료|일부 완료|실행 불가`)와 다음을 저장하고, 같은 내용을 사용자에게 보여 줍니다.

```markdown
## 성능 측정 결과: <모드> <라벨>

- 조건: <커밋·dirty, 실행 횟수, 라우트, Chrome·Lighthouse 버전, 스로틀링, 백엔드 없이 preview>
- 결과 파일: reports/perf/<라벨>.json, <실행 폴더>

### 수치

(라우트별 표: 지표, 중앙값, 편차. compare면 이전, 이후, 변화, 판정)

### 번들

| 항목 | 크기 | gzip |
(JS 합계, CSS 합계, 큰 파일)

### 해석

- 근거가 있는 것과 추정을 구분해서

### 측정하지 않은 것·한계

- 백엔드 없이 재서 /api 실패 상태의 화면입니다. 렌더링 성능은 재지 않았습니다.

### 다음 단계

- 한 번에 하나만 바꾸는 개선 후보
```

- 형식은 `docs/performance-measurement.md`의 "결과 기록 형식"을 따릅니다.
- `<실행 폴더>/doc-section.md`에 문서의 "측정 기록" 절에 붙일 초안을 씁니다. 제목은 `### <라벨> (<날짜>, <커밋>)`이고(`대상:bundle`만 실행해 라벨이 없으면 `### 번들 분석`), 측정 조건, 결과 표, 번들, 해석, 한계를 같은 형식으로 담습니다.
- `AskUserQuestion`으로 `doc-section.md`를 `docs/performance-measurement.md`의 "측정 기록" 절 끝에 추가할지 묻습니다. 승인하면 그 파일만 `Edit`으로 추가하고, 거절하면 초안만 남깁니다. 승인 없이 문서를 고치지 않습니다.
- 끝에 다음 행동을 한 가지만 제안합니다(예: "한 가지만 바꾸고 `after`를 재볼까요?").

## 하지 않을 것

- 코드, 설정, 의존성, 측정 스크립트 수정. 개선은 측정 뒤 사용자 요청으로 진행합니다.
- CI, develop·main 서버, 다른 주소를 대상으로 하는 측정.
- 서브 에이전트 병렬 호출, 측정 중 다른 빌드·테스트 실행.
- 승인 없는 문서 수정, 승인 없는 `reports/perf/` 덮어쓰기와 삭제.
- `.env` 계열 파일 읽기.
- 결과 파일과 `reports/`의 커밋, 커밋과 push.
