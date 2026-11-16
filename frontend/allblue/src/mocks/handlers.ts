import type { AnyHandler } from "msw";
import { http, HttpResponse } from "msw/http";
import type {
  CollectionHeatmapResponse,
  CollectionSummaryResponse,
  CollectionTrendResponse,
} from "../api/collections";
import type { MockSimulationResponse } from "../api/mockSimulation";
import type { RobotState } from "../api/robots";

const baseUrl = import.meta.env.VITE_API_BASE_URL;

/** `GET /api/connections/latest`의 백엔드 실제 응답 형태. 상태는 대문자로 온다. */
const latestConnection = {
  state: "NORMAL",
  since_last_heartbeat_ms: 153,
};

/** `GET /api/connections/summary` 백엔드 실제 응답 형태 */
const connectionSummary = {
  uptime_ratio: 0.967,
  disconnect_count: 1,
  avg_disconnect_ms: 2_580_000,
  max_disconnect_ms: 2_580_000,
  last_disconnect: {
    started_at: "2026-10-19T05:13:03.000+09:00",
    ongoing: false,
  },
};

/** `GET /api/connections/timeline` 백엔드 실제 응답 형태(최근 6시간). 상태는 대문자로 온다. */
const connectionTimeline = {
  window_start: "2026-10-19T04:32:00.000+09:00",
  window_end: "2026-10-19T10:32:00.000+09:00",
  segments: [
    {
      state: "NORMAL",
      start: "2026-10-19T04:32:00.000+09:00",
      end: "2026-10-19T05:13:03.000+09:00",
    },
    {
      state: "DISCONNECTED",
      start: "2026-10-19T05:13:03.000+09:00",
      end: "2026-10-19T05:56:15.000+09:00",
    },
    {
      state: "NORMAL",
      start: "2026-10-19T05:56:15.000+09:00",
      end: null,
    },
  ],
};

/** `GET /api/robots/latest` 백엔드 실제 응답 형태 */
const latestRobotState: RobotState = {
  ts: "2026-10-19T09:30:00.000+09:00",
  depth_m: 1.8,
  angle: { roll: 0, pitch: 0, yaw: 0 },
  rc: "stop",
};

/** `GET /api/robots/replay` 백엔드 실제 응답 형태(10초 간격 3건) */
const robotReplay = {
  from: "2026-10-19T09:35:00.000+09:00",
  to: "2026-10-19T10:35:00.000+09:00",
  samples: [
    {
      ts: "2026-10-19T10:00:00.000+09:00",
      depth_m: 1.2,
      angle: { roll: 0, pitch: 0, yaw: 0 },
      rc: "forward",
    },
    {
      ts: "2026-10-19T10:00:10.000+09:00",
      depth_m: null,
      angle: null,
      rc: "no_signal",
    },
    {
      ts: "2026-10-19T10:00:20.000+09:00",
      depth_m: 3.5,
      angle: { roll: 0, pitch: 0, yaw: 0 },
      rc: "up",
    },
  ],
};

/** 명세 3-3 예시 */
const collectionSummary: CollectionSummaryResponse = {
  today: { starfish: 12, sea_urchin: 5, total: 17 },
  this_week: { starfish: 58, sea_urchin: 21, total: 79 },
};

/** 명세 3-4 예시. 종은 백엔드 실제 응답처럼 대문자로 둔다. */
const collectionPage = {
  items: [
    {
      id: 1523,
      event_id: "b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d",
      collected_at: "2026-10-19T09:35:00.000+09:00",
      species: "STARFISH",
      depth_m: 2.35,
    },
    {
      id: 1522,
      event_id: "a1c9e2f0-0000-4000-8000-000000000001",
      collected_at: "2026-10-19T09:30:00.000+09:00",
      species: "SEA_URCHIN",
      depth_m: null,
    },
  ],
  next_cursor: null,
};

/** 명세 3-5 예시 */
const collectionDetail = {
  ...collectionPage.items[0],
  received_at: "2026-10-19T09:35:00.180+09:00",
  front_image_url: "https://example.com/collections/1523_front.jpg",
  bottom_image_url: "https://example.com/collections/1523_bottom.jpg",
};

/** 명세 3-7 예시 */
const collectionTrend: CollectionTrendResponse = {
  range: "7d",
  days: [
    { date: "2026-10-15", starfish: 8, sea_urchin: 3, total: 11 },
    { date: "2026-10-16", starfish: 0, sea_urchin: 0, total: 0 },
  ],
};

/** 명세 3-8 예시 */
const collectionHeatmap: CollectionHeatmapResponse = {
  range: "7d",
  rows: [
    {
      date: "2026-10-15",
      counts: [
        0, 0, 0, 0, 0, 0, 0, 0, 1, 4, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      ],
    },
    {
      date: "2026-10-21",
      counts: [
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        2,
        1,
        0,
        1,
        0,
        0,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ],
    },
  ],
};

/**
 * 테스트에서 특정 응답이 필요하면 `server.use(...)`로 덮어쓴다.
 */
/** 목 데이터 생성이 멈춘 상태 */
const mockSimulationStopped: MockSimulationResponse = {
  running: false,
  collection_interval: null,
  started_at: null,
  ends_at: null,
  counts: { heartbeat: 0, state: 0, collection: 0 },
};

export const handlers: AnyHandler[] = [
  http.get(`${baseUrl}/api/admin/mock/simulation`, () =>
    HttpResponse.json(mockSimulationStopped),
  ),
  http.get(`${baseUrl}/api/ping`, () =>
    HttpResponse.json({
      status: "ok",
      server_time: "2026-10-19T09:35:00.000+09:00",
    }),
  ),
  http.get(`${baseUrl}/api/connections/latest`, () =>
    HttpResponse.json(latestConnection),
  ),
  http.get(`${baseUrl}/api/connections/summary`, () =>
    HttpResponse.json(connectionSummary),
  ),
  http.get(`${baseUrl}/api/connections/timeline`, () =>
    HttpResponse.json(connectionTimeline),
  ),
  http.get(`${baseUrl}/api/robots/latest`, () =>
    HttpResponse.json(latestRobotState),
  ),
  http.get(`${baseUrl}/api/robots/replay`, () =>
    HttpResponse.json(robotReplay),
  ),
  http.get(`${baseUrl}/api/collections/summary`, () =>
    HttpResponse.json(collectionSummary),
  ),
  http.get(`${baseUrl}/api/collections/trend`, () =>
    HttpResponse.json(collectionTrend),
  ),
  http.get(`${baseUrl}/api/collections/heatmap`, () =>
    HttpResponse.json(collectionHeatmap),
  ),
  http.get(`${baseUrl}/api/collections/:id`, () =>
    HttpResponse.json(collectionDetail),
  ),
  http.get(`${baseUrl}/api/collections`, () =>
    HttpResponse.json(collectionPage),
  ),
];
