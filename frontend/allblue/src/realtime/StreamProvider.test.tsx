import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { createFakeSources } from "../test/fakeEventSource";
import { useStreamControls } from "./StreamContext";
import StreamProvider from "./StreamProvider";

function ReconnectButton() {
  const { reconnect } = useStreamControls();
  return (
    <button type="button" onClick={reconnect}>
      재연결
    </button>
  );
}

function renderProvider() {
  const fake = createFakeSources();
  const view = render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <StreamProvider createSource={fake.createSource}>
          <ReconnectButton />
        </StreamProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
  return { ...fake, view };
}

describe("StreamProvider", () => {
  it("StrictMode에서도 열린 연결은 하나만 남고 /api/stream으로 연결한다", () => {
    // given
    // when
    const { sources } = renderProvider();

    // then
    const open = sources.filter((source) => !source.closed);
    expect(open).toHaveLength(1);
    expect(open[0].url).toBe(`${import.meta.env.VITE_API_BASE_URL}/api/stream`);
  });

  it("언마운트하면 연결을 닫는다", () => {
    // given
    const { sources, view } = renderProvider();

    // when
    view.unmount();

    // then
    expect(sources.every((source) => source.closed)).toBe(true);
  });

  it("useStreamControls의 reconnect로 연결을 새로 연다", async () => {
    // given
    const user = userEvent.setup();
    const { sources } = renderProvider();
    const before = sources.length;

    // when
    await user.click(screen.getByRole("button", { name: "재연결" }));

    // then
    expect(sources).toHaveLength(before + 1);
    expect(sources.filter((source) => !source.closed)).toHaveLength(1);
  });
});
