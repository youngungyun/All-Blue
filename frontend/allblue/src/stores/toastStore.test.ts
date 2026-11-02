import { describe, expect, it } from "vitest";
import { useToastStore } from "./toastStore";

describe("useToastStore", () => {
  it("최근 3개까지만 남긴다", () => {
    // given
    const { show } = useToastStore.getState();

    // when
    ["1", "2", "3", "4"].forEach((title) => show({ title, description: "" }));

    // then
    expect(useToastStore.getState().toasts.map((toast) => toast.title)).toEqual(
      ["2", "3", "4"],
    );
  });

  it("닫은 토스트만 뺀다", () => {
    // given
    const { show } = useToastStore.getState();
    show({ title: "A", description: "" });
    show({ title: "B", description: "" });
    const [first] = useToastStore.getState().toasts;

    // when
    useToastStore.getState().dismiss(first.id);

    // then
    expect(useToastStore.getState().toasts.map((toast) => toast.title)).toEqual(
      ["B"],
    );
  });
});
