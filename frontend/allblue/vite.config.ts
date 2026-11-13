/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { visualizer } from "rollup-plugin-visualizer";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // ANALYZE일 때만 번들 분석 리포트를 만든다. 사람이 보는 treemap(HTML)과, scripts/perf/bundle-summary.mjs가 읽는 raw-data(JSON).
    ...(process.env.ANALYZE
      ? [
          visualizer({
            filename: "reports/bundle.html",
            template: "treemap",
            gzipSize: true,
          }),
          visualizer({
            filename: "reports/bundle.json",
            template: "raw-data",
            gzipSize: true,
          }),
        ]
      : []),
  ],
  // 로컬 개발: /api를 백엔드로 넘겨 서버(nginx)와 같은 주소 구조로 만든다. VITE_API_BASE_URL은 비워 둔다.
  server: {
    proxy: {
      "/api": "http://localhost:8080",
    },
  },
  test: {
    environment: "jsdom",
    // Node의 fetch는 상대 경로를 받지 않으므로 테스트에서는 절대 주소를 쓴다. MSW 핸들러도 이 주소를 기준으로 한다.
    env: {
      VITE_API_BASE_URL: "http://localhost:8080",
      VITE_MEDIA_BASE_URL: "http://localhost:8889",
    },
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    reporters: process.env.CI ? ["default", "junit"] : ["default"],
    outputFile: { junit: "reports/vitest-junit.xml" },
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/main.tsx",
        "src/mocks/**",
        "src/test/**",
        "src/**/*.test.{ts,tsx}",
        "src/**/*.d.ts",
      ],
      reporter: ["text-summary", "json-summary", "html", "cobertura"],
      thresholds: {
        lines: 50,
      },
    },
  },
});
