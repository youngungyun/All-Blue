import { expect, test } from "./fixtures";

test.describe("테마", () => {
  test("다크를 고르면 다크 색이 적용되고 새로고침해도 유지된다", async ({
    page,
  }) => {
    // given
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");

    // when
    await page.getByRole("radio", { name: "다크 모드" }).click();

    // then
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(17, 19, 23)",
    );
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("radio", { name: "다크 모드" })).toBeChecked();
  });

  test("시스템 설정이면 OS 테마를 따른다", async ({ page }) => {
    // given
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");

    // when
    await page.getByRole("radio", { name: "시스템 설정" }).click();

    // then
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(17, 19, 23)",
    );
  });

  test("저장된 선택이 없으면 시스템 설정이 선택된다", async ({ page }) => {
    // given
    await page.goto("/");

    // when
    const system = page.getByRole("radio", { name: "시스템 설정" });

    // then
    await expect(system).toBeChecked();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  });

  test("선택을 바꾸면 선택 배경이 새 버튼 자리로 움직인다", async ({
    page,
  }) => {
    // given
    await page.goto("/");
    const group = page.getByRole("radiogroup", { name: "화면 테마" });
    const indicator = group.locator("span[aria-hidden=true]").first();
    const dark = page.getByRole("radio", { name: "다크 모드" });

    // when
    await dark.click();

    // then
    await expect
      .poll(async () => {
        const [from, to] = await Promise.all([
          indicator.boundingBox(),
          dark.boundingBox(),
        ]);
        return from && to ? Math.round(from.x - to.x) : null;
      })
      .toBe(0);
  });
});
