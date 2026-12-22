// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks, sizes and motion of the phone
// building blocks in a real browser. Runs on the `iphone` project. The stories it reads, by id:
//
// phone-button--variants    xl, no icon: "Primary" (no variant, no size), "Secondary", "Tertiary",
//                           "Destructive"
// phone-button--sizes       icon "plus" on each: "Small" sm secondary, "Medium" md tertiary,
//                           "Large" xl destructive
// phone-button--states      "Disabled" primary, "Disabled destructive", "Loading" (icon and loading)
// phone-badge--tones        "Success", "Warning", "Error", "Info", "Neutral", each in its own tone
// phone-avatar--sizes       "Dana Rosen" sm, md, lg, in this order
// phone-card--surface       a Card with the text "Card"
// phone-input--states       "Client name" (placeholder "Full name"), "Phone" with the error
//                           "Enter a phone number"
// phone-checkbox--states    "Paid in cash", and "Select job" with hideLabel
// phone-segmented--states   "When": "Now" (picked), "Later today", "Pick a day"
// phone-groupcard--kinds    "Needs you" with rows "Kevin Brooks", "James Carter", "Linda Park", no
//                           note; and a card with no title and no note, rows "Dani" and "Mike"
// phone-listrow--kinds      lines "From yesterday" neutral, "No tech yet" warning, "41 min late" error
// phone-listrow--narrow     a GroupCard 320 wide, one row: a title of over 40 letters that starts with
//                           "Sarah Miller", `amount` "$1,240.00" and a Button "Assign" as `end`
import { readFileSync } from "node:fs";
import { tokens } from "@jovi/tokens";
import { expect, type Locator, type Page, test } from "@playwright/test";

const { text, bg, border, action, status } = tokens.color.semantic;
const CLEAR = "rgba(0, 0, 0, 0)";
const PRESSED = 0.97;

const channels = (hex: string) =>
  [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
const rgb = (hex: string) => `rgb(${channels(hex).join(", ")})`;

type StoryIndex = { entries: Record<string, { id: string }> };

async function open(page: Page, id: string) {
  const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8")) as StoryIndex;
  expect(Object.keys(index.entries), `Storybook has the story ${id}`).toContain(id);
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  await page.locator("#storybook-root > *").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

let marks = 0;

/** The first element with round corners in `from` (itself first), or around it, as a locator. */
async function rounded(from: Locator, where: "in" | "around"): Promise<Locator> {
  marks += 1;
  const mark = `look-${marks}`;
  const found = await from.evaluate(
    (node, args) => {
      const list: Element[] = [node];
      if (args.where === "in") list.push(...node.querySelectorAll("*"));
      else for (let up = node.parentElement; up; up = up.parentElement) list.push(up);
      const look = list.find(
        (item) => Number.parseFloat(getComputedStyle(item).borderTopLeftRadius) > 0,
      );
      look?.setAttribute(`data-${args.mark}`, "");
      return Boolean(look);
    },
    { mark, where },
  );
  expect(found, `an element with round corners ${where} it`).toBe(true);
  return from.page().locator(`[data-${mark}]`);
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("The element is not drawn");
  return { ...found, endX: found.x + found.width, bottom: found.y + found.height };
}

/** Opacity as seen: every element around it counts. */
const opacity = (locator: Locator) =>
  locator.evaluate((node) => {
    let seen = 1;
    for (let up: Element | null = node; up; up = up.parentElement)
      seen *= Number(getComputedStyle(up).opacity);
    return seen;
  });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const label = (page: Page, name: string) => page.getByText(name, { exact: true });

async function expectText(
  locator: Locator,
  look: { size: number; weight?: string; color: string },
) {
  await expect(locator).toHaveCSS("font-size", `${look.size}px`);
  if (look.weight) await expect(locator).toHaveCSS("font-weight", look.weight);
  await expect(locator).toHaveCSS("color", rgb(look.color));
}

async function expectBorder(look: Locator, color: string) {
  await expect(look).toHaveCSS("border-top-color", rgb(color));
  await expect(look).toHaveCSS("border-top-style", "solid");
  await expect(look).toHaveCSS("border-top-width", "1px");
}

async function expectTarget(target: Locator) {
  const { width, height } = await box(target);
  expect(width).toBeGreaterThanOrEqual(44);
  expect(height).toBeGreaterThanOrEqual(44);
}

test.describe("Button", () => {
  test("Given a phone Button with no variant or size, then it is primary and xl: 48 high, white, ink border, ink 16/600 label, a shadow, fully round", async ({
    page,
  }) => {
    await open(page, "phone-button--variants");

    const look = await rounded(button(page, "Primary"), "in");

    const { height } = await box(look);
    const radius = await look.evaluate((node) =>
      Number.parseFloat(getComputedStyle(node).borderTopLeftRadius),
    );
    expect(height).toBe(48);
    expect(radius).toBeGreaterThanOrEqual(24);
    await expect(look).toHaveCSS("background-color", rgb(bg.surface));
    await expectBorder(look, text.primary);
    await expect(look).not.toHaveCSS("box-shadow", "none");
    await expectText(label(page, "Primary"), { size: 16, weight: "600", color: text.primary });
  });

  test("Given each variant, then secondary is white with the border/strong line and a gray 500 label, tertiary is blue with no fill and no border, and destructive is red with a white label", async ({
    page,
  }) => {
    await open(page, "phone-button--variants");

    const secondary = await rounded(button(page, "Secondary"), "in");
    const tertiary = await rounded(button(page, "Tertiary"), "in");
    const destructive = await rounded(button(page, "Destructive"), "in");

    await expect(secondary).toHaveCSS("background-color", rgb(bg.surface));
    await expectBorder(secondary, border.strong);
    await expectText(label(page, "Secondary"), { size: 16, weight: "500", color: text.secondary });
    await expect(tertiary).toHaveCSS("background-color", CLEAR);
    const line = await tertiary.evaluate((node) => {
      const { borderTopWidth, borderTopColor } = getComputedStyle(node);
      return borderTopWidth === "0px" ? "none" : borderTopColor;
    });
    expect(["none", CLEAR]).toContain(line);
    await expectText(label(page, "Tertiary"), { size: 16, weight: "600", color: text.link });
    await expect(destructive).toHaveCSS("background-color", rgb(action.destructive));
    await expectText(label(page, "Destructive"), { size: 16, weight: "600", color: text.onAction });
  });

  test("Given sm and md, then the look is 36 and 40 high and the touch target is at least 44 by 44", async ({
    page,
  }) => {
    await open(page, "phone-button--sizes");

    for (const [name, height] of [
      ["Small", 36],
      ["Medium", 40],
    ] as const) {
      const look = await box(await rounded(button(page, name), "in"));

      expect(look.height, name).toBe(height);
      await expectTarget(button(page, name));
    }
  });

  test("Given icon, then it is drawn before the label in the label's color (16 on sm, 20 on md and xl)", async ({
    page,
  }) => {
    await open(page, "phone-button--sizes");

    for (const [name, size, color] of [
      ["Small", 16, text.secondary],
      ["Medium", 20, text.link],
      ["Large", 20, text.onAction],
    ] as const) {
      const icon = button(page, name).locator("svg");
      const [drawn, words] = [await box(icon), await box(label(page, name))];

      expect([drawn.width, drawn.height], name).toEqual([size, size]);
      expect(drawn.endX, name).toBeLessThanOrEqual(words.x);
      await expect(icon).toHaveCSS("stroke", rgb(color));
      await expect(label(page, name)).toHaveCSS("color", rgb(color));
    }
  });

  test("Given disabled, then it is drawn at 45% (destructive 50%); given loading, then the label stays next to the spinner", async ({
    page,
  }) => {
    await open(page, "phone-button--states");

    const primary = await opacity(label(page, "Disabled"));
    const destructive = await opacity(label(page, "Disabled destructive"));

    expect(primary).toBeCloseTo(0.45, 2);
    expect(destructive).toBeCloseTo(0.5, 2);
    const spinner = await box(button(page, "Loading").getByRole("progressbar"));
    expect(spinner.endX).toBeLessThanOrEqual((await box(label(page, "Loading"))).x);
  });

  test("Given a pressed Button, then primary and secondary fill with bg/selected, tertiary with bg/brand-subtle and destructive with action/destructive-pressed", async ({
    page,
  }) => {
    await open(page, "phone-button--variants");

    for (const [name, fill] of [
      ["Primary", bg.selected],
      ["Secondary", bg.selected],
      ["Tertiary", bg.brandSubtle],
      ["Destructive", action.destructivePressed],
    ] as const) {
      const look = await rounded(button(page, name), "in");
      const rest = await look.evaluate((node) => getComputedStyle(node).backgroundColor);

      await button(page, name).hover();
      await page.mouse.down();
      await expect(look).toHaveCSS("background-color", rgb(fill));
      await page.mouse.up();

      await expect(look).toHaveCSS("background-color", rest);
    }
  });
});

type Frame = { at: number; scale: number };

/** Holds "Primary" for 800 ms and lets go; gives its scale on every frame of both halves. */
async function framesOfAPress(page: Page): Promise<{ held: Frame[]; released: Frame[] }> {
  const look = await rounded(button(page, "Primary"), "in");
  await look.evaluate((node) => {
    const rest = node.getBoundingClientRect().width;
    const frames: Frame[] = [];
    Object.assign(window, { pressFrames: frames });
    const frame = () => {
      frames.push({ at: performance.now(), scale: node.getBoundingClientRect().width / rest });
      requestAnimationFrame(frame);
    };
    frame();
  });
  const take = () =>
    page.evaluate(() => {
      const { pressFrames } = window as unknown as { pressFrames: Frame[] };
      return pressFrames.splice(0);
    });

  await button(page, "Primary").hover();
  await page.mouse.down();
  await page.waitForTimeout(800);
  const held = await take();
  await page.mouse.up();
  await page.waitForTimeout(800);
  return { held, released: await take() };
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.0015;
const moved = (frames: Frame[]) => frames.filter(({ scale }) => !near(scale, 1));

test.describe("Press motion", () => {
  test("Given motion is on, when a Button is pressed, then it scales to 97% and is still 350 ms later, and it goes back to 100% when released", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page, "phone-button--variants");

    const { held, released } = await framesOfAPress(page);

    const start = moved(held)[0]?.at ?? Number.NaN;
    // 100 ms more than the press takes: a busy machine draws late.
    const after = held.filter(({ at }) => at > start + 450);
    expect(after.length).toBeGreaterThan(0);
    expect(after.filter(({ scale }) => !near(scale, PRESSED))).toEqual([]);
    expect(released.at(-1)?.scale).toBeCloseTo(1, 3);
  });

  test("Given reduced motion is on, when a Button is pressed, then its scale stays at 100%, like the web", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "phone-button--variants");

    const { held, released } = await framesOfAPress(page);

    expect(held.length).toBeGreaterThan(0);
    expect(moved([...held, ...released])).toEqual([]);
  });

  test("Given reduced motion is turned on while the app is open, when a Button is pressed next, then it does not scale", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page, "phone-button--variants");
    const before = await framesOfAPress(page);

    await page.emulateMedia({ reducedMotion: "reduce" });
    const next = await framesOfAPress(page);

    expect(moved(before.held).length).toBeGreaterThan(0);
    expect(moved([...next.held, ...next.released])).toEqual([]);
  });
});

test.describe("Badge, Avatar, Card", () => {
  test("Given each Badge tone, then the dot has its status color, the text is text/secondary, there is no fill", async ({
    page,
  }) => {
    await open(page, "phone-badge--tones");

    for (const [name, color] of [
      ["Success", status.success],
      ["Warning", status.warning],
      ["Error", status.danger],
      ["Info", status.info],
      ["Neutral", status.neutral],
    ] as const) {
      const badge = label(page, name).locator("xpath=..");
      const dot = badge.locator('[aria-hidden="true"]');

      const { width, height } = await box(dot);

      expect([width, height], name).toEqual([6, 6]);
      await expect(dot).toHaveCSS("background-color", rgb(color));
      await expect(label(page, name)).toHaveCSS("color", rgb(text.secondary));
      await expect(label(page, name)).toHaveCSS("background-color", CLEAR);
      await expect(badge).toHaveCSS("background-color", CLEAR);
    }
  });

  test('Given <Avatar name="Dana Rosen">, then it is 24, 32 or 40 wide', async ({ page }) => {
    await open(page, "phone-avatar--sizes");
    const avatars = page.getByRole("img", { name: "Dana Rosen", exact: true });
    await expect(avatars).toHaveCount(3);

    const sizes = await Promise.all((await avatars.all()).map(box));

    expect(sizes.map(({ width }) => width)).toEqual([24, 32, 40]);
    expect(sizes.map(({ height }) => height)).toEqual([24, 32, 40]);
  });

  test("Given a Card, then it is white with a 1 pt border/default line, radius 24 and padding 20", async ({
    page,
  }) => {
    await open(page, "phone-card--surface");

    const card = await rounded(label(page, "Card"), "around");

    await expect(card).toHaveCSS("background-color", rgb(bg.surface));
    await expectBorder(card, border.default);
    await expect(card).toHaveCSS("border-top-left-radius", "24px");
    for (const side of ["top", "right", "bottom", "left"])
      await expect(card).toHaveCSS(`padding-${side}`, "20px");
  });
});

/** WCAG contrast of two hex colors. */
function contrast(one: string, other: string): number {
  const light = (hex: string) => {
    const [r = 0, g = 0, b = 0] = channels(hex)
      .map((channel) => channel / 255)
      .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [dark = 0, bright = 0] = [light(one), light(other)].sort((a, b) => a - b);
  return (bright + 0.05) / (dark + 0.05);
}

test.describe("Input", () => {
  const field = (page: Page, name: string) => page.getByRole("textbox", { name });

  test("Given an Input, then its label is above it, and it is at least 48 high with 16 text, radius 12 and a border/strong line, and border/brand when focused", async ({
    page,
  }) => {
    await open(page, "phone-input--states");
    const input = field(page, "Client name");
    const look = await rounded(input, "around");

    const { y, height } = await box(look);

    expect((await box(label(page, "Client name"))).bottom).toBeLessThanOrEqual(y);
    expect(height).toBeGreaterThanOrEqual(48);
    await expectText(input, { size: 16, color: text.primary });
    await expect(look).toHaveCSS("border-top-left-radius", "12px");
    await expectBorder(look, border.strong);
    await input.focus();
    await expectBorder(look, border.brand);
  });

  test("Given error, then the text is under the field in status/danger, the line is red also when focused", async ({
    page,
  }) => {
    await open(page, "phone-input--states");
    const input = field(page, "Phone");
    const error = label(page, "Enter a phone number");
    const look = await rounded(input, "around");

    expect((await box(error)).y).toBeGreaterThanOrEqual((await box(look)).bottom);
    await expect(error).toHaveCSS("color", rgb(status.danger));
    await expectBorder(look, status.danger);
    await input.focus();
    await expect(input).toBeFocused();
    await expectBorder(look, status.danger);
  });

  test("Given a placeholder, then its color is text/quaternary (at least 4.5:1 on white)", async ({
    page,
  }) => {
    await open(page, "phone-input--states");

    const color = await field(page, "Client name").evaluate(
      (node) => getComputedStyle(node, "::placeholder").color,
    );

    await expect(field(page, "Client name")).toHaveAttribute("placeholder", "Full name");
    expect(color).toBe(rgb(text.quaternary));
    expect(contrast(text.quaternary, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });
});

test("Given a Checkbox with or without hideLabel, then its target is at least 44 by 44 and the label names it", async ({
  page,
}) => {
  await open(page, "phone-checkbox--states");

  for (const name of ["Paid in cash", "Select job"]) {
    const checkbox = page.getByRole("checkbox", { name, exact: true });
    const look = await box(await rounded(checkbox, "in"));

    expect([look.width, look.height], name).toEqual([16, 16]);
    await expectTarget(checkbox);
  }
});

test("Given a Segmented, then the track is 36 high, the options are equally wide and each target is at least 44 high", async ({
  page,
}) => {
  await open(page, "phone-segmented--states");
  const group = page.getByRole("radiogroup", { name: "When", exact: true });
  const radios = await group.getByRole("radio").all();

  const track = await group.evaluate(
    (node, color) =>
      [node, ...node.querySelectorAll("*")]
        .find((item) => getComputedStyle(item).backgroundColor === color)
        ?.getBoundingClientRect().height,
    rgb(bg.selected),
  );
  const targets = await Promise.all(radios.map(box));

  expect(track).toBe(36);
  expect(targets).toHaveLength(3);
  const widths = targets.map(({ width }) => width);
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
  for (const { height } of targets) expect(height).toBeGreaterThanOrEqual(44);
});

/** Where a card has a border/default line across it (a border, or a thin view), from its top. */
const linesOf = (card: Locator) =>
  card.evaluate((node, color) => {
    const top = node.getBoundingClientRect().top;
    const found = [...node.querySelectorAll("*")].flatMap((item) => {
      const style = getComputedStyle(item);
      const { top: y, bottom, width, height } = item.getBoundingClientRect();
      if (width < node.getBoundingClientRect().width / 2) return [];
      const lines: number[] = [];
      if (Number.parseFloat(style.borderTopWidth) > 0 && style.borderTopColor === color)
        lines.push(y);
      if (Number.parseFloat(style.borderBottomWidth) > 0 && style.borderBottomColor === color)
        lines.push(bottom);
      if (height > 0 && height < 2 && style.backgroundColor === color) lines.push(y);
      return lines;
    });
    return found.map((y) => y - top).sort((a, b) => a - b);
  }, rgb(border.default));

test.describe("GroupCard and ListRow", () => {
  /** For each gap between two neighbors, and after the last, how many lines there are. */
  async function linesBelow(card: Locator, page: Page, titles: string[]) {
    const { y, height } = await box(card);
    const tops = await Promise.all(
      titles.map(async (name) => (await box(label(page, name))).y - y),
    );
    const lines = await linesOf(card);
    return {
      above: lines.filter((line) => line < (tops[0] ?? 0)).length,
      below: tops.map((top, index) => {
        const next = tops[index + 1] ?? height;
        return lines.filter((line) => line > top && line < next).length;
      }),
    };
  }

  test("Given a GroupCard with a title and three rows, then the title is a heading on a bg/selected band, there is a line between rows and none after the last, and the corners are 24", async ({
    page,
  }) => {
    await open(page, "phone-groupcard--kinds");
    const heading = page.getByRole("heading", { name: "Needs you", exact: true });
    const card = await rounded(label(page, "Kevin Brooks"), "around");

    const band = await heading.evaluate((node, color) => {
      for (let up: Element | null = node; up; up = up.parentElement)
        if (getComputedStyle(up).backgroundColor === color) return up.getBoundingClientRect().width;
      return 0;
    }, rgb(bg.selected));
    const { below } = await linesBelow(card, page, ["Kevin Brooks", "James Carter", "Linda Park"]);

    // The card's own 1 pt line is on both sides.
    expect(band).toBeGreaterThanOrEqual((await box(card)).width - 2);
    expect(below).toEqual([1, 1, 0]);
    await expect(card).toHaveCSS("border-top-left-radius", "24px");
    await expect(card).toHaveCSS("border-bottom-right-radius", "24px");
    await expect(card).toHaveCSS("background-color", rgb(bg.surface));
    await expectBorder(card, border.default);
  });

  test("Given no title, then there is no band and no line above the first row", async ({
    page,
  }) => {
    await open(page, "phone-groupcard--kinds");
    const card = await rounded(label(page, "Dani"), "around");

    const bands = await card.evaluate(
      (node, color) =>
        [...node.querySelectorAll("*")].filter(
          (item) => getComputedStyle(item).backgroundColor === color,
        ).length,
      rgb(bg.selected),
    );
    const lines = await linesBelow(card, page, ["Dani", "Mike"]);

    expect(bands).toBe(0);
    expect(lines).toEqual({ above: 0, below: [1, 0] });
  });

  test("Given tone warning or error, then only the line has that color", async ({ page }) => {
    await open(page, "phone-listrow--kinds");

    for (const [line, color] of [
      ["From yesterday", text.tertiary],
      ["No tech yet", status.warning],
      ["41 min late", status.danger],
    ] as const) {
      await expect(label(page, line)).toHaveCSS("color", rgb(color));
      // The title is the text right before the line.
      const title = label(page, line).locator("xpath=preceding::*[text()][1]");
      await expect(title).toHaveCSS("color", rgb(text.primary));
      await expect(title).toHaveCSS("font-weight", "500");
    }
  });

  test("Given a long title at 320 wide, then it wraps, and end and amount stay inside the card", async ({
    page,
  }) => {
    await open(page, "phone-listrow--narrow");
    const title = page.getByText(/^Sarah Miller.{28,}$/);
    const card = await box(await rounded(title, "around"));

    const words = await box(title);
    const parts = [button(page, "Assign"), label(page, "$1,240.00")];

    expect(card.width).toBe(320);
    expect(words.height).toBeGreaterThanOrEqual(2 * tokens.text.body.lineHeight);
    for (const part of await Promise.all([title, ...parts].map(box))) {
      expect(part.x).toBeGreaterThanOrEqual(card.x);
      expect(part.endX).toBeLessThanOrEqual(card.endX);
      expect(part.bottom).toBeLessThanOrEqual(card.bottom);
    }
  });
});
