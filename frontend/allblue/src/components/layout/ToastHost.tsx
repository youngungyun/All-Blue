import { Toast } from "radix-ui";
import { Link } from "react-router";
import { useToastStore } from "../../stores/toastStore";

/**
 * 실시간 알림(새 수거)을 화면 오른쪽 위에 띄운다. Figma "섹션/실시간 알림 토스트"(5:113)
 *
 * 정보성 알림이라 `type="background"`(스크린 리더에 polite)로 띄우고 5초 뒤 닫는다.
 * 키보드는 F8로 알림 영역에 들어간다(Radix 기본).
 */
export default function ToastHost() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <Toast.Provider label="알림" duration={5_000} swipeDirection="right">
      {toasts.map((toast) => (
        <Toast.Root
          key={toast.id}
          type="background"
          onOpenChange={(open) => {
            if (!open) {
              dismiss(toast.id);
            }
          }}
          className="flex items-center gap-3 rounded-popover bg-toast px-4 py-3 text-white shadow-toast data-[state=open]:animate-toast-in"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <Toast.Title className="text-body font-bold">
              {toast.title}
            </Toast.Title>
            <Toast.Description className="text-label text-white/80">
              {toast.description}
            </Toast.Description>
          </div>
          {toast.action && (
            <Toast.Action
              asChild
              altText={`${toast.action.label}: ${toast.title}`}
            >
              <Link
                to={toast.action.to}
                className="grid h-8 shrink-0 place-items-center rounded-control border border-white/60 px-3 text-label font-bold text-white transition-colors duration-150 hover:bg-white/10"
              >
                {toast.action.label}
              </Link>
            </Toast.Action>
          )}
        </Toast.Root>
      ))}
      <Toast.Viewport className="fixed top-4 right-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2 outline-none" />
    </Toast.Provider>
  );
}
