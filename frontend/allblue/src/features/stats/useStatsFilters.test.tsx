import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Profiler } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../../test/render";
import {
  useCollectionParam,
  useHeatmapFilters,
  useRecordsFilters,
  useTrendRange,
} from "./useStatsFilters";

/** 훅마다 렌더 횟수를 센다. 형제 컴포넌트라 서로의 렌더에 끌려가지 않는다. */
const renders = { trend: 0, heatmap: 0, records: 0, collection: 0 };

/** 자식이 다시 렌더될 때마다 `renders[name]`을 올린다. */
function Counted({
  name,
  children,
}: {
  name: keyof typeof renders;
  children: ReactNode;
}) {
  return (
    <Profiler
      id={name}
      onRender={() => {
        renders[name] += 1;
      }}
    >
      {children}
    </Profiler>
  );
}

function TrendProbe() {
  const [{ range }, setRange] = useTrendRange();
  return (
    <button onClick={() => void setRange({ range: "30d" })}>
      추이 {range}
    </button>
  );
}

function HeatmapProbe() {
  const [{ heatmapRange, heatmapSpecies }, setFilters] = useHeatmapFilters();
  return (
    <button onClick={() => void setFilters({ heatmapRange: "30d" })}>
      히트맵 {heatmapRange} {heatmapSpecies}
    </button>
  );
}

function RecordsProbe() {
  const [{ species, order }, setFilters] = useRecordsFilters();
  return (
    <button onClick={() => void setFilters({ species: "starfish" })}>
      기록 {species} {order}
    </button>
  );
}

function CollectionProbe() {
  const [{ collection }, setCollection] = useCollectionParam();
  return (
    <button onClick={() => void setCollection({ collection: 7 })}>
      상세 {collection ?? "없음"}
    </button>
  );
}

function renderProbes(route = "/stats") {
  renders.trend = 0;
  renders.heatmap = 0;
  renders.records = 0;
  renders.collection = 0;
  renderWithProviders(
    <>
      <Counted name="trend">
        <TrendProbe />
      </Counted>
      <Counted name="heatmap">
        <HeatmapProbe />
      </Counted>
      <Counted name="records">
        <RecordsProbe />
      </Counted>
      <Counted name="collection">
        <CollectionProbe />
      </Counted>
    </>,
    { route },
  );
}

describe("useStatsFilters", () => {
  it("URL의 값을 각 훅이 읽고, 없는 값은 기본값을 쓴다", () => {
    // given
    // when
    renderProbes("/stats?range=30d&species=sea_urchin&collection=3");

    // then
    expect(screen.getByRole("button", { name: "추이 30d" })).toBeDefined();
    expect(screen.getByRole("button", { name: "히트맵 7d all" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "기록 sea_urchin desc" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "상세 3" })).toBeDefined();
  });

  it("수거 기록 조건을 바꾸면 그 훅만 다시 렌더하고 URL에 남긴다", async () => {
    // given
    const user = userEvent.setup();
    renderProbes();
    const before = { ...renders };

    // when
    await user.click(screen.getByRole("button", { name: /^기록/ }));
    await screen.findByRole("button", { name: "기록 starfish desc" });

    // then
    expect(renders.records).toBeGreaterThan(before.records);
    expect(renders.trend).toBe(before.trend);
    expect(renders.heatmap).toBe(before.heatmap);
    expect(renders.collection).toBe(before.collection);
    await waitFor(() => {
      expect(window.location.search).toBe("?species=starfish");
    });
  });

  it("추이 기간을 바꿔도 히트맵과 수거 기록 훅은 다시 렌더하지 않는다", async () => {
    // given
    const user = userEvent.setup();
    renderProbes();
    const before = { ...renders };

    // when
    await user.click(screen.getByRole("button", { name: /^추이/ }));
    await screen.findByRole("button", { name: "추이 30d" });

    // then
    expect(renders.heatmap).toBe(before.heatmap);
    expect(renders.records).toBe(before.records);
    expect(renders.collection).toBe(before.collection);
  });

  it("상세를 열어도 추이와 히트맵 훅은 다시 렌더하지 않는다", async () => {
    // given
    const user = userEvent.setup();
    renderProbes();
    const before = { ...renders };

    // when
    await user.click(screen.getByRole("button", { name: /^상세/ }));
    await screen.findByRole("button", { name: "상세 7" });

    // then
    expect(renders.trend).toBe(before.trend);
    expect(renders.heatmap).toBe(before.heatmap);
    expect(renders.records).toBe(before.records);
  });
});
