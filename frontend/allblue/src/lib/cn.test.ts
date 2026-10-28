import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("같은 종류의 클래스가 겹치면 뒤의 것을 남긴다", () => {
    // given
    const inputs = ["px-3 py-2", "px-4"];

    // when
    const result = cn(...inputs);

    // then
    expect(result).toBe("py-2 px-4");
  });

  it("커스텀 글자 크기 토큰과 글자색을 함께 남긴다", () => {
    // given
    const inputs = ["text-body text-fg", "text-label"];

    // when
    const result = cn(...inputs);

    // then
    expect(result).toBe("text-fg text-label");
  });

  it("커스텀 모서리 토큰끼리는 뒤의 것을 남긴다", () => {
    // given
    const inputs = ["rounded-control", "rounded-card"];

    // when
    const result = cn(...inputs);

    // then
    expect(result).toBe("rounded-card");
  });

  it("거짓 값과 객체 조건을 합친다", () => {
    // given
    const isActive = false;

    // when
    const result = cn("flex", isActive && "bg-accent", { "text-fg": true });

    // then
    expect(result).toBe("flex text-fg");
  });
});
