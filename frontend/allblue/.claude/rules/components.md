---
name: components
description: React 컴포넌트와 화면(features), 스타일(Tailwind)을 작성하거나 수정할 때 따르는 규칙
paths:
  - "src/components/**"
  - "src/features/**"
  - "src/App.tsx"
  - "src/**/*.css"
---

# 컴포넌트·스타일 규칙

## 컴포넌트

- 컴포넌트 파일은 그 컴포넌트를 **`export default`** 합니다: `export default function SidebarNav() { … }`. 가져올 때는 파일 이름과 같은 이름을 씁니다: `import SidebarNav from "./SidebarNav";`
- 파일 하나에 컴포넌트 하나입니다(파일 이름 = 컴포넌트 이름, PascalCase). 같은 파일의 보조 컴포넌트·함수는 export하지 않습니다(`react-refresh/only-export-components`).
- 컴포넌트가 아닌 파일(`api`, `hooks`, `stores`, `lib`, `router.tsx`)은 named export를 씁니다.
- 컴포넌트는 표시를 맡고, 데이터 가져오기·변환·상태 전이는 훅으로 뺍니다. 컴포넌트에서 `fetch`, `new EventSource`를 직접 하지 않습니다.
- 데이터 영역에는 로딩·오류·빈 상태를 항상 만듭니다. 오류 상태는 고정 안내 문구와 다시 시도 방법만 보여 주고, `ProblemDetails`의 `title`/`detail`이나 오류 메시지, 상태 코드는 화면에 보여 주지 않습니다.
- null일 수 있는 값(`depth_m`, 자세 각도 `angle`, 히트맵 `null` 칸)은 `-` 같은 표시로 바꿉니다. `NaN`, `undefined`, `null`이 화면에 그대로 나오지 않게 합니다.
- 시각 표시는 `src/lib/time.ts`의 공용 포맷 함수를 거칩니다. 이 함수들은 date-fns와 `@date-fns/tz`의 `TZDate`로 KST(`Asia/Seoul`)를 고정해 포맷합니다. 컴포넌트에서 date-fns, `toLocaleString()`, 날짜 문자열 조작을 직접 쓰지 않습니다. 필요한 포맷이 없으면 `time.ts`에 함수를 추가하고 테스트합니다.
- 다른 상태에서 계산할 수 있는 값은 상태로 두지 않고 렌더 중에 계산합니다. effect로 상태를 맞추지 않습니다.
- `features/*`는 서로 직접 import하지 않습니다. 같이 쓰는 것은 `components`, `hooks`, `lib`로 옮깁니다.

## UI 기본 요소 (Radix UI)

- 대화상자·서랍(`Dialog`), 팝오버(`Popover`), 드롭다운(`DropdownMenu`, `Select`), 탭(`Tabs`), 토글 묶음(`ToggleGroup`), 슬라이더(`Slider`), 툴팁(`Tooltip`)처럼 포커스 이동·키보드 조작이 필요한 요소는 Radix UI(`import { Dialog } from "radix-ui"`)로 만듭니다. 포커스 가두기, Esc 닫기, 방향키 이동을 직접 구현하지 않습니다.
- Radix는 스타일이 없습니다. `index.css` 토큰 클래스로 꾸미고, 상태는 Radix가 붙이는 속성으로 꾸밉니다(예: `data-[state=open]:animate-fade-in`, `data-[state=on]:bg-inverse`).
- 알림 토스트는 sonner의 `toast()`로 띄웁니다. `<Toaster />`는 `AppToaster` 하나뿐이고 모양도 거기서 정합니다. 화면마다 `Toaster`를 두거나 모양을 따로 주지 않습니다.
- 여러 화면에서 같은 모양으로 쓰는 것은 `src/components/ui/`에 감싼 컴포넌트로 두고, 화면은 그것을 씁니다. 처음 한 곳에서만 쓰면 감싸지 않고 바로 써도 됩니다.
- `Dialog`에는 `Dialog.Title`이 있어야 합니다(보이지 않게 하려면 `sr-only`). 설명이 없으면 `Dialog.Content`에 `aria-describedby={undefined}`를 줍니다.
- 날짜 선택은 react-day-picker의 `DayPicker`를 Radix `Popover` 안에 넣어 만듭니다. `timeZone="Asia/Seoul"`과 한국어 locale을 줍니다.

## 스타일 (Tailwind CSS 4)

- Tailwind 유틸리티 클래스를 쓰고, 조건부 클래스와 바깥에서 받은 `className`은 `src/lib/cn.ts`의 `cn()`(clsx + tailwind-merge)으로 합칩니다. 같은 종류의 클래스가 겹치면 뒤의 것이 남습니다. 인라인 `style`은 런타임 값(차트 좌표, 진행률 폭)에만 씁니다.
- `index.css`에 글자 크기·모서리·그림자 같은 토큰을 새로 추가하면 `cn.ts`의 tailwind-merge 설정에도 이름을 추가합니다. 빠뜨리면 `text-body`(크기)를 글자색으로 보고 `text-fg`를 지우는 식으로 클래스가 사라집니다.
- 색·간격의 임의 값(`bg-[#1a2b3c]`)을 반복하지 않습니다. 두 번 이상 쓰는 값은 `src/index.css`의 `@theme` 토큰으로 정의합니다.
- 클래스 순서는 Prettier 플러그인이 정렬합니다. 직접 맞추지 않습니다.

## 애니메이션

- 라이브러리(framer-motion 등) 없이 CSS로 합니다. 시간과 곡선은 `index.css` 토큰을 씁니다.
  - 색 변화(hover, 선택): `transition-colors duration-150`
  - 크기·위치 변화(사이드바 접기): `transition-[width] duration-200 ease-standard`
  - 나타나고 사라지는 요소(서랍, 대화상자, 팝오버): Radix `data-[state=open]`/`data-[state=closed]`에 `animate-*` 토큰(`fade-in/out`, `drawer-in/out`)을 붙입니다. Radix가 닫힘 애니메이션이 끝날 때까지 요소를 남겨 둡니다.
  - 테마 전환: `useApplyTheme`이 `<html data-theme>`만 바꾸고 애니메이션은 넣지 않습니다. View Transitions API는 카메라 영상 색이 잠깐 물빠져 보이고, 전체 요소 색 transition은 요소가 많은 화면에서 렉이 걸려서 쓰지 않습니다.
- 길이는 200ms 이하로 짧게 둡니다. 관제 화면이라 값이 늦게 보이면 안 됩니다. 0.5초마다 바뀌는 `state` 값(수심, 자세)에는 전환 효과를 넣지 않습니다.
- `prefers-reduced-motion: reduce`이면 움직임을 없앱니다. `index.css`가 CSS 애니메이션 길이를 0에 가깝게 줄이고, JS로 시작하는 효과(테마 색 전환)는 코드에서 확인해 건너뜁니다.

## 접근성 기본

- 클릭 가능한 요소는 `<button>`(동작) 또는 `<a>`(이동)입니다. `div`에 `onClick`을 달지 않습니다.
- 의미 있는 이미지에는 `alt`, 장식 이미지에는 `alt=""`를 씁니다. 수거 이미지는 종과 시각을 `alt`에 넣습니다.
- 연결 상태(normal/delayed/disconnected), 종(불가사리/성게)을 색으로만 구분하지 않고 글자나 아이콘을 함께 씁니다.
- 폼 요소(필터, 정렬)에는 연결된 `label`이 있어야 합니다.
