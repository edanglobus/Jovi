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

// B374 (agent-os/specs/2026-12-23-0011-web-side-panel-job). Stories: "Beside" and "Dimmed" each
// have a button "Open job #1042" that opens the panel "Kevin Brooks" (`modal` false and true) and a
// second button on the page, "Another job", after it.
async function openPanel(page: Page, story: "beside" | "dimmed", width: number) {
  await page.setViewportSize({ width, height: 800 });
  await open(page, `web-drawer--${story}`);
  const trigger = page.getByRole("button", { name: "Open job #1042" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const panel = page
    .getByRole("dialog", { name: "Kevin Brooks" })
    .or(page.getByRole("region", { name: "Kevin Brooks" }));
  await expect(panel).toBeVisible();
  return { trigger, panel };
}

test("web-drawer size: Given a page under 600 px, then the panel fills the screen and nothing scrolls sideways", async ({
  page,
}) => {
  for (const width of [599, 390]) {
    const { panel } = await openPanel(page, "beside", width);

    // It slides in first.
    await expect.poll(async () => (await panel.boundingBox())?.x).toBe(0);
    const box = await panel.boundingBox();
    const sideways = await page.evaluate(() => {
      const all = [document.documentElement, ...document.querySelectorAll("[aria-labelledby] *")];
      return all.filter((one) => one.scrollWidth > one.clientWidth && one.clientWidth > 0).length;
    });

    expect(box).toEqual({ x: 0, y: 0, width, height: 800 });
    expect(sideways).toBe(0);
  }
});

test("web-drawer keys: Given a keyboard, then Escape closes the panel and focus goes back to what opened it; Tab stays inside a dimmed panel and can leave one beside the page", async ({
  page,
}) => {
  const leaves = [];
  for (const [story, width] of [
    ["dimmed", 1440],
    ["beside", 1199],
    ["beside", 1440],
  ] as const) {
    const { trigger, panel } = await openPanel(page, story, width);
    await expect(panel.locator(":focus").or(panel.and(page.locator(":focus")))).toHaveCount(1);

    let left = false;
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press("Tab");
      left ||= (await panel.locator(":focus").count()) === 0;
    }
    leaves.push(left);
    // From inside again, as Escape belongs to the panel.
    await panel.getByRole("button", { name: "Close" }).focus();
    await page.keyboard.press("Escape");

    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
  }

  expect(leaves).toEqual([false, false, true]);
});

test("web-navsheet keys: Escape closes, Tab stays inside, focus returns to the trigger", async ({
  page,
}) => {
  await open(page, "web-navsheet--from-a-trigger");
  const trigger = page.getByRole("button", { name: "Open menu" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Menu" });
  await expect(sheet).toBeVisible();
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press("Tab");
    await expect(sheet.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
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

test("web-ranktable click: a press on any number of a linked row opens it", async ({ page }) => {
  await open(page, "web-ranktable--wide-and-narrow");
  const row = page.getByRole("row").filter({ hasText: "$7,135 charged" }).first();
  for (const number of ["32", "$223", "$4,047"]) {
    await page.evaluate(() => window.location.replace("#none"));
    // A real press at that spot: whatever is on top gets it.
    const box = await row.getByText(number, { exact: true }).boundingBox();
    if (!box) throw new Error(`no ${number}`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL(/#dani$/);
  }
});

test("web-columnchart keys: Tab reaches a plain column and shows its numbers", async ({ page }) => {
  await open(page, "web-columnchart--stacked");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("group", { name: /^Jul: Charged/ }).first()).toBeFocused();
  await expect(page.locator(":focus + div")).toBeVisible();
  await expect(page.locator(":focus + div")).toContainText("Charged");
});

// Web/Button "Variants" draws each variant in sm, md and xl, so its "Default" buttons come in
// threes: the first of each three is that variant's sm.
const VARIANTS = ["primary", "secondary", "tertiary", "destructive"] as const;
const restingButton = (page: Page, variant: (typeof VARIANTS)[number]) =>
  page.getByRole("button", { name: "Default", exact: true }).nth(VARIANTS.indexOf(variant) * 3);

test("web-button keys: given reduced motion, then a pressed button does not scale or animate and still shows its pressed fill", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "web-button--variants");
  const fills = {
    primary: "rgb(0, 64, 193)", // action/primary-hover
    secondary: "rgb(241, 239, 234)", // bg/selected
    tertiary: "rgb(245, 248, 255)", // bg/brand-subtle
  };

  for (const variant of ["primary", "secondary", "tertiary"] as const) {
    const button = restingButton(page, variant);
    await button.focus();
    // Holding Space presses without a mouse, so the fill cannot come from hover.
    await page.keyboard.down("Space");
    const look = await button.evaluate((node) => {
      const { scale, transitionProperty, backgroundColor } = getComputedStyle(node);
      return { pressed: node.matches(":active"), scale, transitionProperty, backgroundColor };
    });
    await page.keyboard.up("Space");

    expect(look.pressed, variant).toBe(true);
    expect(["none", "1"], variant).toContain(look.scale);
    expect(look.transitionProperty, variant).toBe("none");
    expect(look.backgroundColor, variant).toBe(fills[variant]);
  }
});

test("web-button keys: given Tab to a primary button, then it has the 4 px focus/ring around it; given a mouse click, then no ring", async ({
  page,
}) => {
  const ring = /rgba\(21, 94, 239, 0\.2\d*\) 0px 0px 0px 4px/;
  await open(page, "web-button--variants");
  const button = restingButton(page, "primary");

  await button.click();
  await expect(button).toBeFocused();
  await expect(button).not.toHaveCSS("box-shadow", ring);

  // A fresh page: the browser remembers whether the last focus came from a mouse.
  await open(page, "web-button--variants");
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS("box-shadow", ring);
});

// The Groups story keeps `openId` in state and names each open button "Open job for <customer>".
test("web-datatable keys: given Tab to a row's open button, then the row shows the focus ring, and Enter opens it", async ({
  page,
}) => {
  await open(page, "web-datatable--groups");
  const button = page.getByRole("button", { name: "Open job for Kevin Brooks", exact: true });
  await expect(button).toHaveCount(1);
  const row = page.getByRole("row").filter({ has: button });
  // The ring may sit on the row, the button or a pseudo element, but it goes around the whole row.
  const ringed = () =>
    row.evaluate((node) => {
      const width = node.getBoundingClientRect().width;
      return [node, ...node.querySelectorAll("*")].some((part) =>
        [undefined, "::before", "::after"].some((pseudo) => {
          const style = getComputedStyle(part, pseudo);
          const wide = pseudo ? Number.parseFloat(style.width) : part.getBoundingClientRect().width;
          const ring = `${style.boxShadow} ${style.outlineStyle === "none" ? "" : style.outlineColor}`;
          return ring.includes("rgba(21, 94, 239, 0.2") && wide >= width - 8;
        }),
      );
    });
  expect(await ringed()).toBe(false);

  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press("Tab");
    if (await button.evaluate((node) => node === document.activeElement)) break;
  }

  await expect(button).toBeFocused();
  await expect.poll(ringed).toBe(true);
  await expect(button).not.toHaveAttribute("aria-current", "true");
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-current", "true");
});

test("web-datatable keys: given Shift+Tab in a table that scrolls down, then the focused row is never under the sticky labels", async ({
  page,
}) => {
  await open(page, "web-datatable--groups");
  const table = page.getByRole("table", { name: "All jobs" });
  await table.evaluate((node) => {
    if (node.parentElement) node.parentElement.style.maxHeight = "240px";
  });
  const labels = table.locator("thead");
  const last = page.getByRole("button", { name: "Open job for Ana Lopez", exact: true });
  const first = page.getByRole("button", { name: "Open job for Kevin Brooks", exact: true });
  await last.focus();

  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press("Shift+Tab");
    const hidden = await labels.evaluate(
      (node) =>
        node.getBoundingClientRect().bottom -
        (document.activeElement?.getBoundingClientRect().top ?? 0),
    );
    expect(hidden, `stop ${i + 1}`).toBeLessThanOrEqual(1);
    if (await first.evaluate((node) => node === document.activeElement)) break;
  }

  await expect(first).toBeFocused();
});

for (const story of ["web-datatable--groups", "web-datatable--groups-small-screen"]) {
  test(`${story} mouse: given a click on a disabled Button inside a row, then the row does not open`, async ({
    page,
  }) => {
    if (story.endsWith("small-screen")) await page.setViewportSize({ width: 390, height: 720 });
    await open(page, story);
    const openButton = page.getByRole("button", { name: "Open job for Kevin Brooks", exact: true });
    const button = page.getByRole("button", { name: "Assign tech, Kevin Brooks" });
    await button.evaluate((node: HTMLButtonElement) => {
      node.disabled = true;
    });

    const box = await button.boundingBox();
    if (!box) throw new Error("The button is not on the screen");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(openButton).not.toHaveAttribute("aria-current", "true");

    // The rest of the row still opens it.
    await page.getByText("Kevin Brooks", { exact: true }).click();
    await expect(openButton).toHaveAttribute("aria-current", "true");
  });
}

// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short, line (k). The story is the drawer with the
// new job form's controls.
test("web-drawer new job: Given a page under 600 px, then the panel fills the screen, nothing scrolls sideways and the main button stays in view", async ({
  page,
}) => {
  for (const width of [599, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await open(page, "web-drawer--new-job");
    const panel = page.getByRole("dialog", { name: "New job" });
    await expect(panel).toBeVisible();

    await expect.poll(async () => (await panel.boundingBox())?.width).toBe(width);
    expect((await panel.boundingBox())?.x).toBe(0);
    expect(
      await panel.evaluate(
        (node) =>
          [node, ...node.querySelectorAll("*")].filter(
            (one) =>
              ["auto", "scroll"].includes(getComputedStyle(one).overflowX) &&
              one.scrollWidth > one.clientWidth,
          ).length,
      ),
    ).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await expect(panel.getByRole("button", { name: "Send to 2 free techs" })).toBeInViewport();
  }
});

// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes (the line of the field being typed in)
const BLUE = "rgb(80, 134, 238)";
const RED_RING = /^color\(srgb 0\.[67]\d* 0\.\d+ 0\.\d+ \/ 0\.24\) 0px 0px 0px 2px$/;

test("web-input keys: given a field is typed in, then its line is 1 px in the soft blue; given it has a mistake, then the line and the ring are red", async ({
  page,
}) => {
  await open(page, "web-input--states");
  const name = page.getByLabel("Customer name");
  const wrong = page.getByLabel("Amount");
  const red = await wrong.evaluate((field) => getComputedStyle(field).borderTopColor);

  await name.focus();
  await expect(name).toHaveCSS("border-top-color", BLUE);
  await expect(name).toHaveCSS("border-top-width", "1px");

  await wrong.focus();
  await expect(wrong).toHaveCSS("border-top-color", red);
  await expect(wrong).toHaveCSS("box-shadow", RED_RING);
});

test("web-fieldgroup keys: given a row of a card is typed in, then a 1 px line stands inside it; given it has a mistake, then the ring is red", async ({
  page,
}) => {
  await open(page, "web-fieldgroup--typing");
  const lineOf = (label: string) =>
    page.getByLabel(label).evaluate((field) => {
      const row = field.closest(".typing-row") as Element;
      const { content, borderTopColor, borderTopWidth, boxShadow } = getComputedStyle(
        row,
        "::after",
      );
      return { isDrawn: content !== "none", borderTopColor, borderTopWidth, boxShadow };
    });

  await page.getByLabel("Name").focus();
  expect(await lineOf("Phone")).toMatchObject({ isDrawn: false });
  expect(await lineOf("Name")).toMatchObject({
    isDrawn: true,
    borderTopColor: BLUE,
    borderTopWidth: "1px",
  });

  await page.getByLabel("Address").focus();
  expect((await lineOf("Address")).boxShadow).toMatch(RED_RING);
});

test("web-job-list-line: the dots of a line show only under the mouse or from the keyboard (B1027)", async ({
  page,
}) => {
  await open(page, "web-servlex-look--every-job");
  const dots = page.getByRole("button", { name: "What to do with Owen Clark" }).first();
  const shown = page.locator("[data-more]").first();

  await expect(shown).toHaveCSS("opacity", "0");
  await page.getByText("Owen Clark", { exact: true }).first().hover();
  await expect(shown).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(shown).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "Owen Clark", exact: true }).first().focus();
  await page.keyboard.press("Tab");
  await expect(dots).toBeFocused();
  await expect(shown).toHaveCSS("opacity", "1");
});

test("web-job-list-line touch: given no mouse, then a line has no dots and no room for them (B1027)", async ({
  browser,
  baseURL,
}) => {
  const phone = await browser.newContext({
    baseURL: baseURL ?? "",
    hasTouch: true,
    isMobile: true,
  });
  const page = await phone.newPage();
  await open(page, "web-servlex-look--every-job");

  await expect(page.locator("[data-more]").first()).toBeHidden();
  await expect(page.locator("li:has([data-more])").first()).toHaveCSS("padding-left", "8px");
  await phone.close();
});
