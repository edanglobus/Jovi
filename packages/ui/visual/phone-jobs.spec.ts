// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505), "Shared parts": what a real browser must draw. On the `iphone`
// project. The stories it reads, by id (their pictures: stories.spec.ts):
//
// phone-filterchips--row        "Show" with All (on), Needs you 3, In progress, Canceled, This week, Filters · 1:
//                               more than fit in the width of the phone
// phone-groupcard--with-count   GroupCard "Needs you" with `count` "3" and one row
import { tokens } from "@jovi/tokens";
import { expect, test } from "@playwright/test";
import { box, open, rgb } from "./phone-page";

const TOUCH = 44;

test("Given `FilterChips`, then each chip is at least 44 high, in one row that scrolls", async ({
  page,
}) => {
  await open(page, "phone-filterchips--row");
  const chips = page.getByRole("button");
  const { width } = page.viewportSize() ?? { width: 0 };

  const boxes = await Promise.all((await chips.all()).map(box));
  await chips.last().scrollIntoViewIfNeeded();

  expect(boxes.length).toBeGreaterThan(1);
  for (const chip of boxes) expect(chip.height).toBeGreaterThanOrEqual(TOUCH);
  expect(new Set(boxes.map((chip) => Math.round(chip.y))).size).toBe(1);
  expect(boxes.at(-1)?.endX).toBeGreaterThan(width);
  await expect(chips.last()).toBeInViewport({ ratio: 1 });
});

// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 15
test("Given a chosen chip, then its words are blue and an off one's are gray", async ({ page }) => {
  await open(page, "phone-filterchips--row");
  const { text } = tokens.color.semantic;

  await expect(page.getByText("All", { exact: true })).toHaveCSS("color", rgb(text.link));
  await expect(page.getByText("Canceled")).toHaveCSS("color", rgb(text.secondary));
});

test("Given `GroupCard` with a count, then the count is at the end of the band", async ({
  page,
}) => {
  await open(page, "phone-groupcard--with-count");

  const title = await box(page.getByRole("heading", { name: "Needs you" }));
  const count = await box(page.getByText("3", { exact: true }));
  const card = await box(page.locator("#storybook-root .rounded-phone-card"));

  expect(count.x).toBeGreaterThan(title.endX);
  expect(count.y).toBeLessThan(title.bottom);
  expect(count.bottom).toBeGreaterThan(title.y);
  expect(card.endX - count.endX).toBeCloseTo(title.x - card.x, 0);
});
