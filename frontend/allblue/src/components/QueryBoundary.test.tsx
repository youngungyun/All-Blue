import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import QueryBoundary from "./QueryBoundary";

/** `queryFn`이 돌려주는 값(또는 던지는 오류)을 `QueryBoundary`로 보여 주는 시험용 화면 */
function Probe({ queryFn }: { queryFn: () => Promise<string> }) {
  const query = useQuery({ queryKey: ["probe"], queryFn });
  return (
    <QueryBoundary query={query} skeleton={<div>스켈레톤</div>}>
      {(data) => <p>데이터: {data}</p>}
    </QueryBoundary>
  );
}

function renderProbe(queryFn: () => Promise<string>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Probe queryFn={queryFn} />
    </QueryClientProvider>,
  );
}

describe("QueryBoundary", () => {
  it("첫 응답 전에는 스켈레톤과 로딩 상태를 보여 준다", () => {
    // given
    const never = () => new Promise<string>(() => {});

    // when
    renderProbe(never);

    // then
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getByText("스켈레톤")).toBeTruthy();
  });

  it("데이터가 오면 children에 데이터를 넘겨 그린다", async () => {
    // given
    // when
    renderProbe(() => Promise.resolve("수거 3건"));

    // then
    expect(await screen.findByText("데이터: 수거 3건")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("실패하면 오류를 보여 주고 다시 시도하면 다시 받는다", async () => {
    // given
    let calls = 0;
    const flaky = () => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new Error("네트워크 오류"))
        : Promise.resolve("복구됨");
    };
    const user = userEvent.setup();
    renderProbe(flaky);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("불러오지 못했습니다");
    expect(alert.textContent).not.toContain("네트워크 오류");

    // when
    await user.click(screen.getByRole("button", { name: "다시 시도" }));

    // then
    expect(await screen.findByText("데이터: 복구됨")).toBeTruthy();
  });
});
