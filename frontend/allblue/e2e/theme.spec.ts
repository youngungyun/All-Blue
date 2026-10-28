import { expect, test } from "@playwright/test";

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
});
