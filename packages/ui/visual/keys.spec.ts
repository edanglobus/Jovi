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

test("web-dialog keys: Escape closes, Tab stays inside, focus returns to the trigger", async ({
  page,
}) => {
  await open(page, "web-dialog--from-a-trigger");
  const trigger = page.getByRole("button", { name: "Invite a tech" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Invite a tech" });
  await expect(dialog).toBeVisible();
  // Tab many times: focus never leaves the dialog.
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("web-drawer keys: Escape closes, Tab stays inside, focus returns to the trigger", async ({
  page,
}) => {
  await open(page, "web-drawer--from-a-trigger");
  const trigger = page.getByRole("button", { name: "Open job #1042" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", { name: "Job #1042" });
  await expect(drawer).toBeVisible();
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press("Tab");
    await expect(drawer.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("web-menu keys: Enter opens on the first item, arrows move, Escape closes and returns focus", async ({
  page,
}) => {
  await open(page, "web-menu--row-actions");
  const trigger = page.getByRole("button", { name: "Job actions" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Open job" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Assign a tech" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Open job" })).toBeFocused();
});
