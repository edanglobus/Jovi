import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// One screenshot test per story, read from the static Storybook build (index.json).
type StoryIndex = { entries: Record<string, { id: string; type: string }> };
const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8")) as StoryIndex;
const stories = Object.values(index.entries).filter((entry) => entry.type === "story");

for (const story of stories) {
  test(story.id, async ({ page }) => {
    await page.goto(`/iframe.html?id=${story.id}&viewMode=story`);
    await page.locator("#storybook-root").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${story.id}.png`, { fullPage: true });
  });
}
