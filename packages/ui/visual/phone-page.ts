// Shared by the phone specs: opens a story, and reads boxes and colors as the browser drew them.
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";

export const channels = (hex: string) =>
  [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
export const rgb = (hex: string) => `rgb(${channels(hex).join(", ")})`;

type StoryIndex = { entries: Record<string, { id: string }> };

export async function open(page: Page, id: string) {
  const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8")) as StoryIndex;
  expect(Object.keys(index.entries), `Storybook has the story ${id}`).toContain(id);
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await page.locator("#storybook-root > *").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

export async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("The element is not drawn");
  return { ...found, endX: found.x + found.width, bottom: found.y + found.height };
}
