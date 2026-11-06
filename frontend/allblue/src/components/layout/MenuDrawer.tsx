import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRef } from "react";
import logo from "../../assets/logo.webp";
import SidebarNav from "./SidebarNav";

type MenuDrawerProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * 데스크톱보다 좁은 화면의 메뉴 서랍. Radix `Dialog`라서 열린 동안 포커스가 안에 머물고,
 * Esc·배경 클릭·메뉴 이동으로 닫히며, 닫히면 열기 전에 포커스가 있던 버튼으로 돌아간다.
 */
export default function MenuDrawer({ open, onClose }: MenuDrawerProps) {
  const returnFocusRef = useRef<HTMLElement | null>(null);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in desktop:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          // 열기 버튼이 Dialog.Trigger가 아니라서 Radix가 포커스를 돌려줄 곳을 모른다.
          // 열리는 순간의 포커스(메뉴 열기 버튼)를 기억했다가 닫힐 때 돌려준다.
          onOpenAutoFocus={() => {
            returnFocusRef.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusRef.current?.focus();
          }}
          className="fixed inset-y-0 left-0 z-50 flex w-(--layout-drawer) flex-col gap-4 bg-surface p-4 shadow-drawer data-[state=closed]:animate-drawer-out data-[state=open]:animate-drawer-in desktop:hidden"
        >
          <Dialog.Title className="sr-only">메뉴</Dialog.Title>
          <div className="flex items-center justify-between">
            <img src={logo} alt="All Blue" className="ml-3 h-10 w-auto" />
            <Dialog.Close
              aria-label="메뉴 닫기"
              className="grid size-8 place-items-center rounded-control text-fg-muted transition-colors duration-150 hover:bg-surface-muted"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <SidebarNav collapsed={false} onNavigate={onClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
