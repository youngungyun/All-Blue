import { expect, test } from "./fixtures";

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

  test("사이드바를 접으면 로고 대신 40px 아이콘이 보이고 현재 메뉴 배경이 좌우 대칭이다", async ({
    page,
  }) => {
    // given
    await page.goto("/");
    const logo = page.locator("aside").getByRole("img", { name: "All Blue" });
    await expect(logo).toHaveAttribute("src", /logo/);

    // when
    await page.getByRole("button", { name: "메뉴 접기" }).click();

    // then
    await expect(logo).toHaveAttribute("src", /icon/);
    await expect(logo).toHaveCSS("width", "40px");
    await expect(page.locator("aside")).toHaveCSS("width", "72px");
    const link = page.getByRole("link", { name: "메인" });
    const icon = link.locator("svg");
    const [linkBox, iconBox] = await Promise.all([
      link.boundingBox(),
      icon.boundingBox(),
    ]);
    expect(linkBox).not.toBeNull();
    expect(iconBox).not.toBeNull();
    if (linkBox && iconBox) {
      const left = iconBox.x - linkBox.x;
      const right = linkBox.x + linkBox.width - (iconBox.x + iconBox.width);
      expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    }
  });

  test("펼친 사이드바의 로고가 좌우 가운데에 있다", async ({ page }) => {
    // given
    await page.goto("/");

    // when
    const [asideBox, logoBox] = await Promise.all([
      page.locator("aside").boundingBox(),
      page
        .locator("aside")
        .getByRole("img", { name: "All Blue" })
        .boundingBox(),
    ]);

    // then
    expect(asideBox).not.toBeNull();
    expect(logoBox).not.toBeNull();
    if (asideBox && logoBox) {
      // 오른쪽 테두리 1px만큼 안쪽 폭이 좁다.
      const innerCenter = asideBox.x + (asideBox.width - 1) / 2;
      const logoCenter = logoBox.x + logoBox.width / 2;
      expect(Math.abs(innerCenter - logoCenter)).toBeLessThanOrEqual(1);
    }
  });

  test("메뉴 접기와 테마 버튼에 손가락 커서가 나온다", async ({ page }) => {
    // given
    await page.goto("/");

    // when
    const collapse = page.getByRole("button", { name: "메뉴 접기" });
    const darkTheme = page.getByRole("radio", { name: "다크 모드" });

    // then
    await expect(collapse).toHaveCSS("cursor", "pointer");
    await expect(darkTheme).toHaveCSS("cursor", "pointer");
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
