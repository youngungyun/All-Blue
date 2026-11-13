import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CollectionImage from "./CollectionImage";

const ALT = "2026-10-19 09:35:00에 수거한 불가사리";

function renderImage() {
  return render(
    <div className="relative">
      <CollectionImage src="https://example.test/collection.jpg" alt={ALT} />
    </div>,
  );
}

describe("CollectionImage", () => {
  it("이미지에 수거 시각과 종을 담은 대체 텍스트를 붙인다", () => {
    // given
    // when
    renderImage();

    // then
    expect(screen.getByRole("img", { name: ALT })).toBeDefined();
  });

  it("불러오는 동안에는 스크린 리더에 불러오는 중이라고 알린다", () => {
    // given
    // when
    renderImage();

    // then
    expect(screen.getByRole("status").textContent).toBe(
      "이미지를 불러오는 중…",
    );
  });

  it("불러오면 로딩 표시를 걷고 이미지는 그대로 둔다", () => {
    // given
    renderImage();

    // when
    fireEvent.load(screen.getByRole("img", { name: ALT }));

    // then
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("img", { name: ALT })).toBeDefined();
  });

  it("불러오지 못하면 깨진 그림 대신 알림 글자를 보여 준다", () => {
    // given
    renderImage();

    // when
    fireEvent.error(screen.getByRole("img", { name: ALT }));

    // then
    expect(screen.getByRole("alert").textContent).toBe(
      "이미지를 불러오지 못했습니다.",
    );
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
