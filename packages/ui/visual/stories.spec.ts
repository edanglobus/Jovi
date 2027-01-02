import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// One screenshot test per story, read from the static Storybook build (index.json).
type StoryIndex = { entries: Record<string, { id: string; type: string; tags?: string[] }> };
const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8")) as StoryIndex;
const stories = Object.values(index.entries).filter((entry) => entry.type === "story");

for (const story of stories) {
  test(story.id, async ({ page }) => {
    // A story of a web component's look under 900 px.
    if (story.tags?.includes("small-screen"))
      await page.setViewportSize({ width: 390, height: 844 });
    // A story that never stops moving: its picture is what people with reduced motion see.
    if (story.tags?.includes("still")) await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/iframe.html?id=${story.id}&viewMode=story`);
    await page.locator("#storybook-root").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${story.id}.png`, { fullPage: true });
  });
}
