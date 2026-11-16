import { describe, expect, it } from "vitest";
import {
  parseCollectionEvent,
  parseConnectionEvent,
  parsePingEvent,
  parseStateEvent,
  readEventData,
} from "./events";

const STATE = {
  ts: "2026-10-19T09:35:00.000+09:00",
  depth_m: 2.35,
  angle: { roll: 1.25, pitch: -2.8, yaw: 92.1 },
  rc: "forward",
};

const COLLECTION = {
  id: 1523,
  event_id: "b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d",
  collected_at: "2026-10-19T09:35:00.000+09:00",
  species: "starfish",
  depth_m: 2.35,
};

describe("parseStateEvent", () => {
  it("명세 예시를 그대로 돌려준다", () => {
    // given
    // when
    const parsed = parseStateEvent(STATE);

    // then
    expect(parsed).toEqual(STATE);
  });

  it("depth_m과 q가 null이어도 받는다", () => {
    // given
    const data = { ...STATE, depth_m: null, angle: null };

    // when
    const parsed = parseStateEvent(data);

    // then
    expect(parsed).toEqual(data);
  });

  it.each([
    ["시각이 아닌 ts", { ...STATE, ts: "어제" }],
    ["문자열 depth_m", { ...STATE, depth_m: "2.35" }],
    ["성분이 빠진 angle", { ...STATE, angle: { roll: 0, pitch: 0 } }],
    ["모르는 rc", { ...STATE, rc: "jump" }],
    ["객체가 아닌 본문", [STATE]],
  ])("%s이면 null을 돌려준다", (_, data) => {
    // given
    // when
    const parsed = parseStateEvent(data);

    // then
    expect(parsed).toBeNull();
  });
});

describe("parseConnectionEvent", () => {
  it("상태를 소문자로 맞춘다", () => {
    // given
    const data = {
      state: "DISCONNECTED",
      changed_at: "2026-10-19T09:35:00.000+09:00",
    };

    // when
    const parsed = parseConnectionEvent(data);

    // then
    expect(parsed).toEqual({
      state: "disconnected",
      changed_at: "2026-10-19T09:35:00.000+09:00",
    });
  });

  it("모르는 상태면 null을 돌려준다", () => {
    // given
    const data = {
      state: "sleeping",
      changed_at: "2026-10-19T09:35:00.000+09:00",
    };

    // when
    const parsed = parseConnectionEvent(data);

    // then
    expect(parsed).toBeNull();
  });
});

describe("parseCollectionEvent", () => {
  it("명세 예시를 그대로 돌려주고 depth_m null도 받는다", () => {
    // given
    const withNullDepth = { ...COLLECTION, depth_m: null };

    // when
    const parsed = parseCollectionEvent(withNullDepth);

    // then
    expect(parsed).toEqual(withNullDepth);
  });

  it.each([
    ["정수가 아닌 id", { ...COLLECTION, id: 1.5 }],
    ["모르는 species", { ...COLLECTION, species: "jellyfish" }],
    ["event_id 없음", { ...COLLECTION, event_id: undefined }],
  ])("%s이면 null을 돌려준다", (_, data) => {
    // given
    // when
    const parsed = parseCollectionEvent(data);

    // then
    expect(parsed).toBeNull();
  });
});

describe("parsePingEvent", () => {
  it("server_time이 시각이면 돌려주고 아니면 null이다", () => {
    // given
    const valid = { server_time: "2026-10-19T09:35:00.000+09:00" };
    const invalid = { server_time: 1760834100000 };

    // when
    // then
    expect(parsePingEvent(valid)).toEqual(valid);
    expect(parsePingEvent(invalid)).toBeNull();
  });
});

describe("readEventData", () => {
  it("JSON이 아니면 undefined를 돌려준다", () => {
    // given
    // when
    const data = readEventData("{not json");

    // then
    expect(data).toBeUndefined();
  });
});
