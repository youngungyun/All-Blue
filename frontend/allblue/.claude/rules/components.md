---
name: components
description: React 컴포넌트와 화면(features), 스타일(Tailwind)을 작성하거나 수정할 때 따르는 규칙
paths:
  - 'src/components/**'
  - 'src/features/**'
  - 'src/App.tsx'
  - 'src/**/*.css'
---

# 컴포넌트·스타일 규칙

## 컴포넌트

- 함수 컴포넌트와 named export를 씁니다. 파일 하나에 export하는 컴포넌트는 하나입니다(`react-refresh/only-export-components`).
- 컴포넌트는 표시를 맡고, 데이터 가져오기·변환·상태 전이는 훅으로 뺍니다. 컴포넌트에서 `fetch`, `new EventSource`를 직접 하지 않습니다.
- 데이터 영역에는 로딩·오류·빈 상태를 항상 만듭니다. 오류는 `ProblemDetails`의 `title`/`detail`을 사용자가 읽을 수 있게 보여 줍니다.
- null일 수 있는 값(`depth_m`, 쿼터니언 `q`, 히트맵 `null` 칸)은 `-` 같은 표시로 바꿉니다. `NaN`, `undefined`, `null`이 화면에 그대로 나오지 않게 합니다.
- 시각 표시는 `src/lib`의 공용 포맷 함수를 거칩니다. 컴포넌트에서 `toLocaleString()`이나 날짜 문자열 조작을 직접 하지 않습니다. 표시 타임존은 KST(`Asia/Seoul`)로 고정합니다.
- 다른 상태에서 계산할 수 있는 값은 상태로 두지 않고 렌더 중에 계산합니다. effect로 상태를 맞추지 않습니다.
- `features/*`는 서로 직접 import하지 않습니다. 같이 쓰는 것은 `components`, `hooks`, `lib`로 옮깁니다.

## 스타일 (Tailwind CSS 4)

- Tailwind 유틸리티 클래스를 쓰고, 조건부 클래스는 `clsx`로 합칩니다. 인라인 `style`은 런타임 값(차트 좌표, 진행률 폭)에만 씁니다.
- 색·간격의 임의 값(`bg-[#1a2b3c]`)을 반복하지 않습니다. 두 번 이상 쓰는 값은 `src/index.css`의 `@theme` 토큰으로 정의합니다.
- 클래스 순서는 Prettier 플러그인이 정렬합니다. 직접 맞추지 않습니다.

## 접근성 기본

- 클릭 가능한 요소는 `<button>`(동작) 또는 `<a>`(이동)입니다. `div`에 `onClick`을 달지 않습니다.
- 의미 있는 이미지에는 `alt`, 장식 이미지에는 `alt=""`를 씁니다. 수거 이미지는 종과 시각을 `alt`에 넣습니다.
- 연결 상태(normal/delayed/disconnected), 종(불가사리/성게)을 색으로만 구분하지 않고 글자나 아이콘을 함께 씁니다.
- 폼 요소(필터, 정렬)에는 연결된 `label`이 있어야 합니다.
