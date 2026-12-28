// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Tab bar, Tab page). Looks, sizes, touches and
// motion in a real browser, on the `iphone` project. Every story here fills the screen
// (`layout: "fullscreen"`, as high as the window). The stories it reads, by id:
//
// phone-tabbar--with-action     Today (open), Jobs, Money, Me and the action "New job", `bottomInset`
//                               34; a pressed tab opens. Behind the bar a pressable page fills the
//                               screen and says "Page pressed 0", then 1, 2...
// phone-tabbar--no-action       the same tabs, no action, `bottomInset` 0
// phone-tabbar--with-count      as with-action, "2 need you" on Jobs; --with-long-count: "9+"
// phone-tabbar--right-to-left   as with-action, laid out right to left
// phone-tabpage--full           title "Today", subtitle "4 jobs · $895 booked", `start` the collapsed
//                               Logo "Servlex", `end` a Button "Saved sets", `topInset` 59
// phone-tabpage--with-background   title "Today", `end` a Button "Bell", a `background`, and a scroll "scroll"
//                               longer than the screen that has the title
import { tokens } from "@jovi/tokens";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { box, open, rgb } from "./phone-page";

const { text, bg, action: brandAction } = tokens.color.semantic;
/** `bg/brand-selected`. */
const PILL = "#EFF4FF";
const INSET = 34;

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const action = (page: Page) => page.getByRole("button", { name: "New job", exact: true });
const screen = (page: Page) => {
  const size = page.viewportSize();
  if (!size) throw new Error("The page has no size");
  return size;
};
const middle = ({ x, width }: { x: number; width: number }) => x + width / 2;

/** The nearest round box of a color: around a tab it is the white bar, in the action its blue circle. */
async function roundBox(from: Locator, where: "in" | "around", fill: string = bg.surface) {
  const found = await from.evaluateHandle(
    (node, args) => {
      const list: Element[] = [node];
      if (args.where === "in") list.push(...node.querySelectorAll("*"));
      else for (let up = node.parentElement; up; up = up.parentElement) list.push(up);
      return list.find((item) => {
        const { backgroundColor, borderTopLeftRadius } = getComputedStyle(item);
        return backgroundColor === args.color && Number.parseFloat(borderTopLeftRadius) > 0;
      });
    },
    { where, color: rgb(fill) },
  );
  const element = found.asElement();
  if (!element) throw new Error(`No round box ${where} it`);
  const drawn = await element.boundingBox();
  if (!drawn) throw new Error("The round box is not drawn");
  const look = await element.evaluate((node) => {
    const { borderTopLeftRadius, borderTopColor, borderTopWidth } = getComputedStyle(node);
    return {
      radius: Number.parseFloat(borderTopLeftRadius),
      line: borderTopColor,
      lineWidth: borderTopWidth,
    };
  });
  return { ...drawn, ...look, endX: drawn.x + drawn.width, bottom: drawn.y + drawn.height };
}
const bar = (page: Page) => roundBox(tab(page, "Jobs"), "around");

/** Where every pill on the page is now. */
const pills = (page: Page) =>
  page.evaluate(
    (color) =>
      [...document.querySelectorAll("#storybook-root *")]
        .filter((node) => getComputedStyle(node).backgroundColor === color)
        .map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return { x, y, width, height };
        }),
    rgb(PILL),
  );

async function expectPillOn(page: Page, name: string) {
  const target = await box(tab(page, name));
  const [pill, ...more] = await pills(page);
  if (!pill) throw new Error("No pill is drawn");
  expect(more).toEqual([]);
  expect(Math.abs(middle(pill) - middle(target))).toBeLessThan(1.5);
  expect(pill.width).toBeLessThanOrEqual(target.width + 1);
  expect(pill.y + pill.height / 2).toBeCloseTo(target.y + target.height / 2, 0);
}

/** Presses a tab and gives the pill's middle on every frame of the next 800 ms. */
async function pillFrames(page: Page, name: string): Promise<number[]> {
  await page.evaluate((color) => {
    const seen: number[] = [];
    Object.assign(window, { seenPills: seen });
    const frame = () => {
      const pill = [...document.querySelectorAll("#storybook-root *")].find(
        (node) => getComputedStyle(node).backgroundColor === color,
      );
      if (pill) {
        const { x, width } = pill.getBoundingClientRect();
        seen.push(x + width / 2);
      }
      requestAnimationFrame(frame);
    };
    frame();
  }, rgb(PILL));
  await tab(page, name).click();
  await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
  await page.waitForTimeout(800);
  return page.evaluate(() => (window as unknown as { seenPills: number[] }).seenPills);
}

/** The frames where the pill is neither at its old nor at its new place. */
async function framesBetween(page: Page, from: string, to: string) {
  const places = [middle(await box(tab(page, from))), middle(await box(tab(page, to)))];
  const frames = await pillFrames(page, to);
  expect(frames.length).toBeGreaterThan(0);
  return frames.filter((at) => places.every((place) => Math.abs(at - place) >= 1.5));
}

test.describe("TabBar", () => {
  test("Given the active tab, then it is the only one in text/link, on a bg/brand-selected pill", async ({
    page,
  }) => {
    await open(page, "phone-tabbar--with-action");

    await expectPillOn(page, "Today");

    for (const [name, color] of [
      ["Today", text.link],
      ["Jobs", text.secondary],
      ["Money", text.secondary],
      ["Me", text.secondary],
    ] as const) {
      const words = tab(page, name).getByText(name, { exact: true });
      await expect(words, name).toHaveCSS("color", rgb(color));
      await expect(tab(page, name).locator("svg"), name).toHaveCSS("stroke", rgb(color));
    }
  });

  test("Given an action, then a round blue button 64 wide stands after the bar", async ({
    page,
  }) => {
    await open(page, "phone-tabbar--with-action");

    const [circle, tabs] = [
      await roundBox(action(page), "in", brandAction.primary),
      await bar(page),
    ];

    expect([circle.width, circle.height]).toEqual([64, 64]);
    expect(circle.radius).toBeGreaterThanOrEqual(32);
    expect(circle.x - tabs.endX).toBeCloseTo(12, 0);
    expect(screen(page).width - circle.endX).toBeCloseTo(8, 0);
    expect(circle.y).toBeCloseTo(tabs.y, 0);
  });

  test("Given no action, then no button is drawn and the bar takes the whole row", async ({
    page,
  }) => {
    await open(page, "phone-tabbar--no-action");

    const tabs = await bar(page);

    await expect(action(page)).toHaveCount(0);
    expect(tabs.x).toBeCloseTo(8, 0);
    expect(screen(page).width - tabs.endX).toBeCloseTo(8, 0);
  });

  test("Given the bar, then it is 64 high, white, fully round, 8 from the sides, and each tab is at least 44 by 44", async ({
    page,
  }) => {
    await open(page, "phone-tabbar--with-action");

    const tabs = await bar(page);

    expect(tabs.height).toBe(64);
    expect(tabs.radius).toBeGreaterThanOrEqual(32);
    expect(tabs.x).toBeCloseTo(8, 0);
    for (const name of ["Today", "Jobs", "Money", "Me"]) {
      const { width, height } = await box(tab(page, name));
      expect(width, name).toBeGreaterThanOrEqual(44);
      expect(height, name).toBeGreaterThanOrEqual(44);
    }
  });

  test("Given a bottom inset of 34, then the bar ends 34 above the screen's end; given 0, then 12", async ({
    page,
  }) => {
    const spaceUnder = async (id: string) => {
      await open(page, id);
      return screen(page).height - (await bar(page)).bottom;
    };

    expect(await spaceUnder("phone-tabbar--with-action")).toBeCloseTo(INSET, 0);
    expect(await spaceUnder("phone-tabbar--no-action")).toBeCloseTo(12, 0);
  });

  test("Given a press on the page beside the bar, then the page gets it", async ({ page }) => {
    await open(page, "phone-tabbar--with-action");
    const tabs = await bar(page);
    const row = tabs.y + tabs.height / 2;

    await page.mouse.click(3, row);
    await page.mouse.click(tabs.endX + 6, row);
    await page.mouse.click(screen(page).width / 2, screen(page).height - INSET / 2);

    await expect(page.getByText("Page pressed 3", { exact: true })).toBeVisible();
  });

  test("Given motion is on, when the active tab changes, then the pill moves and ends on the new tab", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page, "phone-tabbar--with-action");

    const between = await framesBetween(page, "Today", "Money");

    expect(between.length).toBeGreaterThan(0);
    await expectPillOn(page, "Money");
  });

  test("Given right-to-left, when the active tab changes, then the pill ends on the new tab", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page, "phone-tabbar--right-to-left");
    const [first, second] = [await box(tab(page, "Today")), await box(tab(page, "Jobs"))];
    expect(first.x).toBeGreaterThan(second.x);
    await expectPillOn(page, "Today");

    await pillFrames(page, "Money");

    await expectPillOn(page, "Money");
  });

  test("Given reduced motion, when the active tab changes, then the pill is on the new tab at once", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "phone-tabbar--with-action");

    const between = await framesBetween(page, "Today", "Money");

    expect(between).toEqual([]);
    await expectPillOn(page, "Money");
  });
});

test.describe("TabPage", () => {
  const title = (page: Page) => page.getByRole("heading", { name: "Today", exact: true });

  test("Given a title, then it is 34 high text at weight 700, on bg/page, below the top inset", async ({
    page,
  }) => {
    await open(page, "phone-tabpage--full");

    const behind = await title(page).evaluate((node) => {
      // Storybook's own page has this color too, so only the story counts.
      for (let up: Element | null = node; up && up.id !== "storybook-root"; up = up.parentElement) {
        const { backgroundColor } = getComputedStyle(up);
        if (backgroundColor !== "rgba(0, 0, 0, 0)") return backgroundColor;
      }
      return null;
    });

    await expect(title(page)).toHaveCSS("font-size", "34px");
    await expect(title(page)).toHaveCSS("font-weight", "700");
    expect(behind).toBe(rgb(bg.page));
    expect((await box(title(page))).y).toBeGreaterThanOrEqual(59);
  });

  // Spec: agent-os/specs/2026-12-27-2300-people-and-my-time
  test("Given a company's whole name as the title, then it is 30 high, smaller than a usual one", async ({
    page,
  }) => {
    await open(page, "phone-tabpage--long-title");

    const name = page.getByRole("heading", { name: /Meadowbrook/ });

    await expect(name).toHaveCSS("font-size", "30px");
  });

  test("Given a subtitle, then it is under the title in text/tertiary", async ({ page }) => {
    await open(page, "phone-tabpage--full");
    const subtitle = page.getByText("4 jobs · $895 booked", { exact: true });

    const [above, under] = [await box(title(page)), await box(subtitle)];

    expect(under.y).toBeGreaterThanOrEqual(above.bottom - 1);
    await expect(subtitle).toHaveCSS("color", rgb(text.tertiary));
  });

  test("Given start and end, then they are on the title's row, before and after it", async ({
    page,
  }) => {
    await open(page, "phone-tabpage--full");

    const words = await box(title(page));
    const logo = await box(page.getByRole("img", { name: "Servlex" }));
    const button = await box(page.getByRole("button", { name: "Saved sets", exact: true }));

    expect(logo.endX).toBeLessThanOrEqual(words.x);
    expect(button.x).toBeGreaterThanOrEqual(words.endX);
    for (const side of [logo, button]) {
      expect(side.y).toBeLessThan(words.bottom);
      expect(side.bottom).toBeGreaterThan(words.y);
    }
  });

  // Spec: agent-os/specs/2026-12-28-1000-full-page-backgrounds
  test("Given a background, then the button is at the screen's end, and once the title is gone it is in a bar with the page's name", async ({
    page,
  }) => {
    await open(page, "phone-tabpage--with-background");
    const bell = page.getByRole("button", { name: "Bell", exact: true });
    const atTop = await box(bell);

    await page.getByTestId("scroll").evaluate((list) => list.scrollTo(0, 300));
    // The one that went up with the title is not read out any more.
    await expect(bell).toBeInViewport();
    await expect(bell).toHaveCount(1);
    const inBar = await box(bell);

    expect(atTop.endX).toBe(screen(page).width - 20);
    expect(inBar.endX).toBe(atTop.endX);
    expect(inBar.y).toBeGreaterThanOrEqual(59);
    expect(inBar.bottom).toBeLessThanOrEqual(59 + 48);
  });
});
