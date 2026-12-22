import { expect, type Page, test } from "@playwright/test";

// Keyboard checks in a real browser (happy-dom cannot fire them). Titles start `web-` so they
// run on the `desktop` project with the screenshots, in the CI `visual` job.
async function open(page: Page, id: string) {
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await page.locator("#storybook-root").waitFor();
}

test("web-segmented keys: one tab stop, arrow keys move the pick", async ({ page }) => {
  await open(page, "web-segmented--states");
  const range = page.getByRole("radiogroup", { name: "Range" });
  const radio = (name: string) => range.getByRole("radio", { name });

  // One tab stop per group: Tab goes from View's pick straight into Range's pick (Month).
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("radiogroup", { name: "View" }).getByRole("radio", { name: "Week" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(radio("Month")).toBeFocused();

  await page.keyboard.press("ArrowLeft");
  await expect(radio("Week")).toBeFocused();
  await expect(radio("Week")).toHaveAttribute("aria-checked", "true");
  await expect(radio("Month")).toHaveAttribute("aria-checked", "false");

  await page.keyboard.press("ArrowRight");
  await expect(radio("Month")).toHaveAttribute("aria-checked", "true");
});

test("web-checkbox keys: Space toggles, Enter does not", async ({ page }) => {
  await open(page, "web-checkbox--states");
  const box = page.getByRole("checkbox", { name: "Send the receipt by text" });

  await page.keyboard.press("Tab");
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Space");
  await expect(box).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Enter");
  await expect(box).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Space");
  await expect(box).toHaveAttribute("aria-checked", "false");
});
