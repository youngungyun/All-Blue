import { expect, test } from "@playwright/test";

test.describe("데스크톱 (1440px)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("사이드바를 접으면 폭이 72px로 줄고 펼치면 232px로 돌아온다", async ({
    page,
  }) => {
    // given
    await page.goto("/");
    const sidebar = page.locator("aside");
    await expect(sidebar).toHaveCSS("width", "232px");

    // when
    await page.getByRole("button", { name: "메뉴 접기" }).click();

    // then
    await expect(sidebar).toHaveCSS("width", "72px");
    await page.getByRole("button", { name: "메뉴 펼치기" }).click();
    await expect(sidebar).toHaveCSS("width", "232px");
  });

  test("메뉴 열기 버튼이 보이지 않는다", async ({ page }) => {
    // given
    await page.goto("/");

    // when
    const menuButton = page.getByRole("button", { name: "메뉴 열기" });

    // then
    await expect(menuButton).toBeHidden();
  });
});

test.describe("모바일 (390px)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("사이드바 대신 메뉴 서랍으로 이동한다", async ({ page }) => {
    // given
    await page.goto("/");
    await expect(page.locator("aside")).toBeHidden();

    // when
    await page.getByRole("button", { name: "메뉴 열기" }).click();
    const drawer = page.getByRole("dialog", { name: "메뉴" });
    await drawer.getByRole("link", { name: "통계" }).click();

    // then
    await expect(drawer).toBeHidden();
    await expect(
      page.getByRole("heading", { level: 1, name: "통계" }),
    ).toBeVisible();
  });

  test("서랍이 열린 동안 Tab 포커스가 서랍 밖으로 나가지 않는다", async ({
    page,
  }) => {
    // given
    await page.goto("/");
    await page.getByRole("button", { name: "메뉴 열기" }).click();
    const drawer = page.getByRole("dialog", { name: "메뉴" });
    await expect(drawer).toBeVisible();

    // when
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("Tab");
    }

    // then
    const focusInsideDrawer = await drawer.evaluate((element) =>
      element.contains(document.activeElement),
    );
    expect(focusInsideDrawer).toBe(true);
  });

  test("Esc로 닫으면 메뉴 열기 버튼으로 포커스가 돌아온다", async ({
    page,
  }) => {
    // given
    await page.goto("/");
    const menuButton = page.getByRole("button", { name: "메뉴 열기" });
    await menuButton.click();
    await expect(page.getByRole("dialog", { name: "메뉴" })).toBeVisible();

    // when
    await page.keyboard.press("Escape");

    // then
    await expect(page.getByRole("dialog", { name: "메뉴" })).toBeHidden();
    await expect(menuButton).toBeFocused();
  });
});
