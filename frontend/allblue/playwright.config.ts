import { defineConfig, devices } from "@playwright/test";

const BASE_URL = "http://localhost:5173";

/**
 * E2E 테스트 설정. Vite 개발 서버를 띄우고 Chromium으로 `e2e/`의 테스트를 돌린다.
 * 화면 크기는 테스트 파일마다 Figma 프레임(1440 · 768 · 390)으로 정한다.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [
        ["list"],
        ["html", { open: "never" }],
        ["junit", { outputFile: "reports/e2e-junit.xml" }],
      ]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    locale: "ko-KR",
    // 브라우저 시간대를 KST가 아니게 둬서, 화면이 KST로 고정되는지 함께 확인한다.
    timezoneId: "UTC",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm dev",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
  },
});
