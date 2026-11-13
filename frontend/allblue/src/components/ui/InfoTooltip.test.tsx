import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import InfoTooltip from "./InfoTooltip";

describe("InfoTooltip", () => {
  it("누르면 열리고 다시 누르면 닫힌다", async () => {
    // given
    const user = userEvent.setup();
    render(<InfoTooltip label="도움말">설명 내용</InfoTooltip>);
    const trigger = screen.getByRole("button", { name: "도움말" });

    // when
    await user.click(trigger);
    const opened = (await screen.findByRole("tooltip")).textContent;
    await user.click(trigger);

    // then
    expect(opened).toBe("설명 내용");
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });

  it("키보드로 포커스하면 열리고 Esc로 닫힌다", async () => {
    // given
    const user = userEvent.setup();
    render(<InfoTooltip label="도움말">설명 내용</InfoTooltip>);

    // when
    await user.tab();
    const opened = await screen.findByRole("tooltip");
    await user.keyboard("{Escape}");

    // then
    expect(opened.textContent).toBe("설명 내용");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
