// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379), "Building blocks": what a real browser must draw. On the
// `iphone` project. The stories it reads, by id (their pictures: stories.spec.ts):
//
// phone-sheetpage--with-footer      in a 100vh box: title "New job", titleEnd "Draft saved", rows taller than the sheet,
//                                   footer Button "Send job to 2 free techs"
// components-choicechips--with-more "Job type" with 4 choices and More
// phone-segmented--none-picked      "Who gets it" with All free techs, One tech, Me and `value` null
// phone-morerow--closed, --open     the New job words, with fields when open
import { expect, type Page, test } from "@playwright/test";
import { box, open } from "./phone-page";

const SHEET = "phone-sheetpage--with-footer";
const STORIES = [
  SHEET,
  "components-choicechips--with-more",
  "phone-segmented--none-picked",
  "phone-morerow--closed",
  "phone-morerow--open",
];
const NARROW = 320;
const LARGE_TEXT = 1.35;

/** Makes every text larger, as the phone's text size setting does. */
const enlargeText = (page: Page) =>
  page.evaluate((scale) => {
    const texts = [
      ...document.querySelectorAll<HTMLElement>('#storybook-root [dir="auto"], input'),
    ];
    const sizes = texts.map((text) => {
      const { fontSize, lineHeight } = getComputedStyle(text);
      return [Number.parseFloat(fontSize), Number.parseFloat(lineHeight)] as const;
    });
    texts.forEach((text, index) => {
      const [size, line] = sizes[index] as readonly [number, number];
      text.style.fontSize = `${size * scale}px`;
      if (!Number.isNaN(line)) text.style.lineHeight = `${line * scale}px`;
    });
  }, LARGE_TEXT);

/** Texts that are cut or stick out of the page. */
const cutTexts = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#storybook-root [dir="auto"]')]
      .filter((text) => {
        const { left, right } = text.getBoundingClientRect();
        const isCut =
          text.scrollWidth > text.clientWidth + 1 || text.scrollHeight > text.clientHeight + 1;
        return isCut || left < 0 || right > window.innerWidth;
      })
      .map((text) => text.textContent),
  );

test("Given `SheetPage` with a footer and content taller than the sheet, then the footer is in view; given `titleEnd`, then it is across from the title", async ({
  page,
}) => {
  await open(page, SHEET);
  const footer = page.getByRole("button", { name: "Send job to 2 free techs" });

  const title = await box(page.getByRole("heading", { name: "New job" }));
  const titleEnd = await box(page.getByText("Draft saved", { exact: true }));
  const { width } = page.viewportSize() ?? { width: 0 };

  await expect(footer).toBeInViewport({ ratio: 1 });
  expect(titleEnd.x).toBeGreaterThanOrEqual(title.endX);
  expect(width - titleEnd.endX).toBeCloseTo(title.x, 0);
  expect(titleEnd.y).toBeLessThan(title.bottom);
  expect(titleEnd.bottom).toBeGreaterThan(title.y);
});

for (const story of STORIES) {
  test(`Given a 320 px wide phone and large text, then nothing is cut and every target is at least 44 high: ${story}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: NARROW, height: 640 });
    await open(page, story);
    await enlargeText(page);

    const targets = await page
      .locator('#storybook-root :is([role="button"], [role="radio"])')
      .all();
    const heights = await Promise.all(targets.map(async (target) => (await box(target)).height));

    expect(await cutTexts(page)).toEqual([]);
    expect(heights.length).toBeGreaterThan(0);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  });
}
