---
name: jsdoc-check
description: ALL Blue 프론트엔드 JSDoc 품질 검사. 사용자가 "JSDoc 검사해줘", "주석 점검해줘", "JSDoc 제대로 썼는지 봐줘", "주석이 코드랑 맞는지 확인해줘"처럼 주석 확인을 요청하면 사용한다. 대상 파일을 정해 scope.md를 쓰고 audit-jsdoc 서브 에이전트(스캔 스크립트 + 내용 비교)를 호출한 뒤, .claude/workspace에 저장된 결과 파일을 검증해 고칠 목록(summary.md)을 보고한다. 코드는 고치지 않는다.
argument-hint: "[파일·디렉터리 경로] (생략하면 develop 대비 변경된 src/**/*.ts(x), 테스트 제외)"
allowed-tools: Agent, Read, Write, Grep, Glob, Bash(git diff *), Bash(git status *), Bash(git rev-parse *), Bash(git branch *), Bash(git merge-base *), Bash(git ls-files *), Bash(date *)
---

# JSDoc 품질 검사 (메인 에이전트)

주석 규칙은 `.claude/rules/comments.md`입니다. 기계적으로 판단할 수 있는 것(누락, 선언 위 `//`, `@param` 이름 불일치)은 스캔 스크립트가 빠짐없이 찾고, 설명이 실제 동작과 맞는지는 `audit-jsdoc` 서브 에이전트가 코드와 비교해 판단합니다. 메인 에이전트는 결과 파일을 읽고 검증합니다.
결과 전달은 `.claude/workspace/README.md` 규칙을 따릅니다.

실행 폴더: `.claude/workspace/jsdoc-{date +%Y%m%d-%H%M%S}/`

## 1. 준비

1. `git rev-parse --short HEAD`, `git branch --show-current`, `git status --porcelain`으로 기준 커밋, 브랜치, dirty 여부를 구합니다.
2. 검사할 파일을 정합니다. 모두 `*.test.ts`, `*.test.tsx`는 뺍니다.
   - 인자가 파일·디렉터리면 그 경로의 `*.ts`, `*.tsx`.
   - 인자가 없으면 `git merge-base HEAD origin/develop`(없으면 `develop`) 대비 변경된 파일(`git diff --name-only --relative --diff-filter=d <base> -- src`)과 추적되지 않는 새 파일(`git ls-files --others --exclude-standard src`) 중 `*.ts`, `*.tsx`. 지운 파일은 넣지 않습니다.
   - git 저장소 루트는 `frontend/allblue`의 위입니다. `--relative`를 빼면 `frontend/allblue/src/…`처럼 루트 기준 경로가 나와 스캔 스크립트가 파일을 찾지 못합니다. 두 목록 모두 `src/…` 형식인지 확인합니다.
   - 변경이 없으면 `src/` 아래 `*.ts`, `*.tsx`를 Glob으로 펼친 파일 목록(테스트 제외). scope.md에는 디렉터리가 아니라 파일 경로를 적습니다.

## 2. scope.md 쓰기

`<실행 폴더>/scope.md`에 공통 frontmatter(`agent: jsdoc-check`)와 다음을 씁니다.

```markdown
# JSDoc 검사 범위

- 기준: .claude/rules/comments.md
- 브랜치·커밋: <브랜치> @ <commit> (커밋하지 않은 변경: 있음|없음)
- 스캔 스크립트: .claude/skills/jsdoc-check/scripts/jsdoc-scan.mjs (결과: jsdoc-scan.json)
- 주의: 코드와 스크립트 수정 금지

## 대상 파일

- 경로
```

## 3. 서브 에이전트 호출

Agent 도구로 `audit-jsdoc`을 부릅니다. 프롬프트는 짧게, 다음만 넣습니다.

> 실행 폴더: `.claude/workspace/jsdoc-{시각}/`. `scope.md`를 읽고 검사한 뒤 결과를 `audit-jsdoc.md`에 저장하세요. 코드는 수정하지 마세요.

## 4. 결과 파일 읽고 검증

서브 에이전트의 응답이 아니라 **실행 폴더의 결과 파일을 읽어서** 정리합니다.

1. **누락 확인**: `audit-jsdoc.md`가 없거나 `status`가 `완료`가 아니면 검사하지 못한 것으로 기록합니다. 통과로 간주하지 않습니다. `jsdoc-scan.json`이 없으면 스캔 없이 검사했다는 사실을 남깁니다.
2. **검증**: `높음`·`중간` 항목은 해당 위치를 직접 읽고 맞는지 확인합니다. 틀렸으면 버리고, 애매하면 `확인 필요`로 둡니다.
3. **묶기**: 같은 원인(예: 매개변수 이름을 바꾸면서 남은 JSDoc)으로 생긴 항목은 하나로 묶습니다.

## 5. summary.md 저장과 보고

`<실행 폴더>/summary.md`에 공통 frontmatter(`agent: jsdoc-check`, 그리고 `result: 통과|문제 있음|검사 못 함`, `high: N`, `medium: N`, `low: N`)와 아래 본문을 저장합니다.

```
## JSDoc 검사 결과: 통과 | 문제 있음 | 검사 못 함

- 검사한 코드: <브랜치> @ <commit>, 커밋하지 않은 변경 있음/없음
- 대상: 파일 N개, 최상위 선언 N개 (스캔 기준)
- 스캔: missing-jsdoc N, line-comment N, unknown-param N, …

### 고칠 순서
1. **요약** — [파일:줄](경로:줄) (근거: 스캔/코드 비교)
   문제 … / 제안 …

### 검사하지 못한 것
- 이유와 함께
```

- 사용자에게는 같은 내용을 보여 주고, 위치는 `[파일명:줄](경로:줄)` 형식으로 씁니다. 끝에 실행 폴더 경로를 적습니다.
- `높음`(동작과 다른 설명, 없는 매개변수)부터 고치도록 순서를 정합니다.
- 코드는 고치지 않습니다. 끝에 "높음 항목부터 고칠까요?"처럼 다음 행동을 한 가지만 제안합니다.
