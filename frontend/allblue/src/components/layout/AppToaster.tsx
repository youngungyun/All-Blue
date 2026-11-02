import { Toaster } from "sonner";
import { useThemeStore } from "../../stores/themeStore";

/**
 * 알림 토스트를 띄우는 자리(sonner). 레이아웃에 한 번만 둔다. 토스트는 어디서든 `toast()`로 띄운다.
 *
 * - 모양은 Figma 토스트(어두운 배경, 흰 글자)라서 sonner 기본 모양을 끄고(`unstyled`) 토큰으로 꾸민다.
 * - 화면을 오래 가리지 않게 2초 뒤 닫힌다. 마우스를 올리면 닫히는 시간이 멈춘다.
 * - 닫는 방법을 보이게 한다: 왼쪽 위 X 버튼, 그리고 손 모양 커서로 오른쪽으로 밀어 닫을 수 있음을 알린다.
 * - 테마는 헤더의 테마 선택을 그대로 따른다.
 */
export default function AppToaster() {
  const theme = useThemeStore((state) => state.preference);

  return (
    <Toaster
      theme={theme}
      position="top-right"
      visibleToasts={3}
      duration={2_000}
      closeButton
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: "알림 닫기",
        classNames: {
          toast:
            "relative flex w-full cursor-grab items-center gap-3 rounded-popover bg-toast py-3 pr-4 pl-10 text-white shadow-toast active:cursor-grabbing",
          content: "flex min-w-0 flex-1 flex-col",
          title: "text-body font-bold",
          description: "text-label text-white/80 tabular-nums",
          closeButton:
            "absolute top-1/2 left-2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-white/70 transition-colors duration-150 hover:bg-white/10 hover:text-white [&_svg]:size-4",
        },
      }}
    />
  );
}
