// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "Screen reader and motion". On the `iphone` project; the
// story is phone-sheetpage--full (SheetPage.stories.tsx). Its picture: stories.spec.ts.
import { tokens } from "@jovi/tokens";
import { expect, type Page, test } from "@playwright/test";
import { box, open, rgb } from "./phone-page";

const STORY = "phone-sheetpage--full";
const title = (page: Page) => page.getByRole("heading", { name: "Who should take it?" });
const offer = (page: Page) => page.getByRole("button", { name: "Offer to both free techs" });

/** Where the title and the offer button are on each frame of 500 ms. */
const frames = (page: Page) =>
  page.evaluate(async () => {
    const seen = new Set<string>();
    const until = performance.now() + 500;
    while (performance.now() < until) {
      const parts = document.querySelectorAll('[role="heading"], [role="button"]');
      seen.add(
        [...parts]
          .map((part) => {
            const { x, y, width, height } = part.getBoundingClientRect();
            return [x, y, width, height].join(",");
          })
          .join(";"),
      );
      await new Promise(requestAnimationFrame);
    }
    return [...seen];
  });

test.describe("SheetPage", () => {
  // Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640)
  test("Given more rows than fit, when the sheet scrolls, then the title and the button stay in place", async ({
    page,
  }) => {
    await open(page, "phone-sheetpage--with-footer");
    const parts = [
      page.getByRole("heading", { name: "New job" }),
      page.getByRole("button", { name: "Send job to 2 free techs" }),
    ];
    const last = page.getByLabel("Name");
    const before = await Promise.all(parts.map(box));
    const lastBefore = (await box(last)).y;

    await last.scrollIntoViewIfNeeded();
    await last.evaluate((field) => field.scrollIntoView({ block: "center" }));

    expect((await box(last)).y).toBeLessThan(lastBefore);
    expect(await Promise.all(parts.map(box))).toEqual(before);
  });

  test("Given a title, a subtitle and a note, then they stand in that order, the subtitle and note in text/tertiary", async ({
    page,
  }) => {
    await open(page, STORY);
    const subtitle = page.getByText("Kevin Brooks · Car key · 3:00 PM, about 1 hr");
    const note = page.getByText("Assign gives it to one tech now.");

    const tops = [title(page), subtitle, offer(page), note].map(
      async (part) => (await box(part)).y,
    );
    const drawn = await Promise.all(tops);

    expect(drawn).toEqual([...drawn].sort((a, b) => a - b));
    for (const line of [subtitle, note]) {
      await expect(line).toHaveCSS("color", rgb(tokens.color.semantic.text.tertiary));
    }
  });

  test("Given Reduce Motion, then buttons don't shrink and SheetPage moves nothing by itself", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, STORY);

    const still = await frames(page);
    const label = offer(page).getByText("Offer to both free techs");
    const before = await box(label);
    await offer(page).hover();
    await page.mouse.down();
    await page.waitForTimeout(300);
    const pressed = await box(label);
    await page.mouse.up();

    expect(still).toHaveLength(1);
    expect(pressed.width).toBeCloseTo(before.width, 1);
  });
});
