import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** 헤더에서 이름(dt)으로 연결 상태 값(dd)을 찾는다. */
function connectionValue(page: Page, name: string) {
  return page
    .getByRole("banner")
    .locator("dl > div")
    .filter({ has: page.getByRole("term").getByText(name, { exact: true }) })
    .getByRole("definition");
}

/** 앱과 따로, Intl로 KST `yyyy-MM-dd (EEE) HH:mm:ss`를 만든다. 브라우저는 UTC라 같으면 KST로 바꾼 것이다. */
function toKstClock(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} (${parts.weekday}) ${parts.hour}:${parts.minute}:${parts.second}`;
}

test.describe("실시간 연결 (1440px)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("SSE와 latest를 받으면 로봇·서버 연결이 정상이고 시각은 KST다", async ({
    page,
  }) => {
    // given
    // page.clock의 가짜 Date는 TZDate(Date 상속)와 맞지 않아 실제 시계로 확인한다.
    await page.goto("/");

    // when
    // 글자와 datetime을 따로 읽으면 그 사이에 1초가 넘어갈 수 있어 한 번에 읽는다.
    const { shown, iso } = await page
      .locator("header time")
      .evaluate((element) => ({
        shown: element.textContent,
        iso: element.getAttribute("datetime"),
      }));

    // then
    await expect(connectionValue(page, "로봇 연결")).toHaveText("정상");
    await expect(connectionValue(page, "서버 연결")).toHaveText("정상");
    expect(shown).toBe(toKstClock(new Date(iso ?? "")));
    await expect(page.getByRole("alert")).toBeHidden();
  });

  test("연결 상태 칸 안에서 이름·i 아이콘·배지가 상하 가운데에 있다", async ({
    page,
  }) => {
    // given
    await page.goto("/");
    await expect(connectionValue(page, "서버 연결")).toHaveText("정상");
    const item = page.getByRole("banner").locator("dl > div").nth(1);

    // when
    const centers = await item.evaluate((element) => {
      const center = (target: Element | null) => {
        const box = target?.getBoundingClientRect();
        return box ? box.top + box.height / 2 : Number.NaN;
      };
      return {
        item: center(element),
        term: center(element.querySelector("dt")),
        icon: center(element.querySelector("button")),
        badge: center(element.querySelector("dd > span")),
      };
    });

    // then
    expect(Math.abs(centers.term - centers.item)).toBeLessThanOrEqual(1);
    expect(Math.abs(centers.icon - centers.item)).toBeLessThanOrEqual(1);
    expect(Math.abs(centers.badge - centers.item)).toBeLessThanOrEqual(1);
  });

  test.describe("SSE가 실패하면", () => {
    test.use({ stream: "fail" });

    test("끊김 배너와 재연결 버튼을 보여 준다", async ({ page }) => {
      // given
      await page.goto("/");

      // when
      const banner = page.getByRole("alert");

      // then
      await expect(banner).toContainText("서버와 연결이 끊겼습니다");
      await expect(
        banner.getByRole("button", { name: "재연결 시도" }),
      ).toBeVisible();
      await expect(connectionValue(page, "서버 연결")).toContainText("끊김");
    });
  });
});
