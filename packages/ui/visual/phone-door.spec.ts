import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";

// The phone door's engine in a real browser (B349): classes become styles and a press moves.
// Runs on the `iphone` project. The box has no text, so it is found by being pressable.
const INK = "rgb(14, 27, 43)"; // text/primary, action/primary
const CARD_RADIUS = "12px";
const PRESSED = 0.97;

type StoryIndex = { entries: Record<string, { id: string; title: string; type: string }> };

async function openBox(page: Page): Promise<Locator> {
  const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8")) as StoryIndex;
  const story = Object.values(index.entries).find(
    (entry) => entry.type === "story" && entry.title === "Foundations/Phone door",
  );
  expect(story, "Storybook has a Foundations/Phone door story").toBeDefined();
  await page.goto(`/iframe.html?id=${story?.id}&viewMode=story`);
  const box = page.locator(
    '#storybook-root :is(button, [role="button"], [tabindex="0"]):not([aria-disabled="true"])',
  );
  await expect(box).toHaveCount(1);
  return box;
}

/** The painted part, by its background class: the pressable itself, or the view in or around it. */
function painted(page: Page): Locator {
  return page.locator("#storybook-root [class*='bg-']").first();
}

/** Presses and lets go, and gives every scale the box had on the way, one per frame. */
async function scalesOfAPress(page: Page, box: Locator): Promise<number[]> {
  const look = painted(page);
  const rest = (await look.boundingBox())?.width ?? 0;
  expect(rest).toBeGreaterThan(0);
  await look.evaluate((node) => {
    const seen: number[] = [];
    Object.assign(window, { seenWidths: seen });
    const frame = () => {
      seen.push(node.getBoundingClientRect().width);
      requestAnimationFrame(frame);
    };
    frame();
  });

  await box.hover();
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await page.waitForTimeout(800);

  const widths = await page.evaluate(
    () => (window as unknown as { seenWidths: number[] }).seenWidths,
  );
  return widths.map((width) => width / rest);
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.0015;
const inBetween = (scales: number[]) =>
  scales.filter((scale) => !near(scale, 1) && !near(scale, PRESSED));

test("Given the Foundations/Phone door story in a browser, when the box is pressed, then it scales to 97%, and back to 100% when released", async ({
  page,
}) => {
  const box = await openBox(page);
  const look = painted(page);
  const rest = (await look.boundingBox())?.width ?? 0;
  const scale = async () => ((await look.boundingBox())?.width ?? 0) / rest;

  await box.hover();
  await page.mouse.down();
  // Longer than the 350 ms spring, so it is the resting scale and not a step on the way.
  await page.waitForTimeout(800);
  const pressed = await scale();
  await page.mouse.up();
  await page.waitForTimeout(800);
  const released = await scale();

  expect(pressed).toBeCloseTo(PRESSED, 2);
  expect(released).toBeCloseTo(1, 2);
});

test("Given reduced motion is on, when the box is pressed, then the scale has no in-between steps", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const moving = await scalesOfAPress(page, await openBox(page));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const still = await scalesOfAPress(page, await openBox(page));

  // The first run proves the frames are caught: with motion on, there are steps.
  expect(inBetween(moving).length).toBeGreaterThan(0);
  expect(inBetween(still)).toEqual([]);
});

test("Given the Foundations/Phone door story, then the box has the ink background, the card radius and the padding its classes ask for", async ({
  page,
}) => {
  await openBox(page);
  const look = painted(page);

  const classes = (await look.getAttribute("class")) ?? "";
  const step = classes.match(/(?:^|\s)p-(\d+)(?:\s|$)/)?.[1];

  expect(step, `a p-<n> class in "${classes}"`).toBeDefined();
  expect(classes).toMatch(/(?:^|\s)rounded-card(?:\s|$)/);
  await expect(look).toHaveCSS("background-color", INK);
  await expect(look).toHaveCSS("border-top-left-radius", CARD_RADIUS);
  await expect(look).toHaveCSS("padding-top", `${Number(step) * 4}px`);
  await expect(look).toHaveCSS("padding-left", `${Number(step) * 4}px`);
});
