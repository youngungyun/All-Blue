import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/stats", "/admin"];
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`접근성 (${colorScheme})`, () => {
    for (const path of PAGES) {
      test(`${path} 화면에 WCAG AA 위반이 없다`, async ({ page }) => {
        // given
        await page.emulateMedia({ colorScheme });
        await page.goto(path);
        await expect(page.getByRole("main")).toBeVisible();

        // when
        const result = await new AxeBuilder({ page })
          .withTags(WCAG_AA)
          .analyze();

        // then
        expect(result.violations).toEqual([]);
      });
    }
  });
}
