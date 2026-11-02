import { create } from "zustand";

/** 화면에 띄울 알림 하나 */
export type ToastItem = {
  id: number;
  title: string;
  description: string;
  /** 있으면 알림 안에 이동 링크를 보여 준다. */
  action?: { label: string; to: string };
};

/** 한 번에 보여 줄 최대 개수. 수거가 몰려도 화면을 덮지 않게 오래된 것부터 뺀다. */
const MAX_TOASTS = 3;

type ToastStore = {
  toasts: ToastItem[];
  show: (toast: Omit<ToastItem, "id">) => void;
  dismiss: (id: number) => void;
  /** 초기 상태로 되돌린다. 테스트에서 쓴다. */
  reset: () => void;
};

let nextId = 1;

/** 토스트 대기열. `ToastHost`가 그린다. */
export const useToastStore = create<ToastStore>()((set) => ({
  toasts: [],
  show: (toast) =>
    set((current) => ({
      toasts: [...current.toasts, { ...toast, id: nextId++ }].slice(
        -MAX_TOASTS,
      ),
    })),
  dismiss: (id) =>
    set((current) => ({
      toasts: current.toasts.filter((toast) => toast.id !== id),
    })),
  reset: () => set({ toasts: [] }),
}));
