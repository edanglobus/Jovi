// Settings, Business (B474): the rows, the Google row, the tabs, the preview and who sees what. Spec:
// agent-os/specs/2026-12-23-0013-web-settings-business. Pictures: design/v4/onboarding/web-settings-business*.png.
// The lines of B295 (agent-os/specs/2026-12-20-2025-google-review-link) and B324 (tabs) hold here on
// the rows, in place of the Business details drawer. Assumed markup: test/settings-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  auth,
  B,
  business,
  callsOf,
  cancel,
  edit,
  failed,
  field,
  findRow,
  hold,
  inRow,
  invite,
  isOpen,
  lists,
  named,
  open,
  owner,
  press,
  preview,
  row,
  save,
  says,
  settle,
  setUp,
  setWindowWidth,
  shown,
  tearDown,
  tech,
  type,
  wait,
  words,
  world,
  writes,
} from "../../../../test/settings-page.fake";
import * as pages from "..";

vi.mock("../../../api", async () => (await import("../../../../test/settings-page.fake")).fakeApi);
vi.mock("../../auth", async () => (await import("../../../../test/settings-page.fake")).fakeAuth);
vi.mock(
  "../../../config",
  async () => (await import("../../../../test/settings-page.fake")).fakeConfig,
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SEARCH = "Find your business on Google";
const EXPIRED = "0193b6a0-7c00-7000-8000-0000000000e2";
const brightHome = {
  placeId: "ChIJbright-home_1",
  name: "Bright Home Services",
  address: "1910 Greenville Ave, Dallas, TX",
};
const places = [
  brightHome,
  {
    placeId: "ChIJbright-plumbing_2",
    name: "Bright Home Services Plumbing",
    address: "88 Oak Lawn Ave, Dallas, TX",
  },
  { placeId: "ChIJbright-3", name: "Bright Home Cleaning", address: "5 Elm St, Dallas, TX" },
  { placeId: "ChIJbright-4", name: "Bright Home Roofing", address: "7 Main St, Plano, TX" },
  { placeId: "ChIJbright-5", name: "Bright Home Glass", address: null },
];

const show = (path?: string) => open(pages, path);

beforeEach(setUp);
afterEach(tearDown);

describe("Rows", () => {
  it('Given a business with everything set, when `/settings` opens, then "What customers see" shows Logo, Name, Phone, Address and Google reviews, "Techs and pay" shows Tech share, Settle-up day and Team, and "Region" shows Time zone, each with its saved value', async () => {
    await show();

    expect(lists()).toEqual([
      ["What customers see", ["Logo", "Name", "Phone", "Address", "Google reviews"]],
      ["Techs and pay", ["Tech share", "Settle-up day", "Team"]],
      ["Tax", ["Tax rate", "Who keeps the tax"]],
      ["Region", ["Time zone"]],
    ]);
    expect(says("Logo")).toContain("bright-home-logo.png");
    expect(says("Name")).toContain("Bright Home Services");
    expect(says("Phone")).toContain("214-555-0142");
    expect(says("Address")).toContain("1910 Greenville Ave, Dallas, TX 75206");
    expect(says("Google reviews")).toContain("Bright Home Services, Dallas");
    expect(says("Google reviews")).toContain("1910 Greenville Ave, Dallas, TX");
    expect(says("Google reviews")).toContain("The review email opens this page");
    expect(says("Tech share")).toContain("35% of each job, after parts");
    expect(says("Settle-up day")).toContain("Friday");
    expect(says("Settle-up day")).toContain("This week closes Fri, Dec 25");
    expect(says("Team")).toContain("3 techs, 1 invite waiting");
    expect(says("Time zone")).toContain("Central Time, Chicago");
    expect(says("Time zone")).toContain("Sets the day a job belongs to");
    expect(callsOf("getBusinessDetails")).toEqual([{ params: { businessId: A } }]);
  });

  it('Given an owner on Settings, when the page shows, then it shows "Settings" and "Your business, your team and your own account."', async () => {
    await show();

    expect(shown()).toContain("Settings");
    expect(shown()).toContain("Your business, your team and your own account.");
    expect(shown()).not.toContain("Coming soon");
    expect(findRow("Name")).toBeDefined();
  });

  it('Given no phone, address or Google place, when the page shows, then each says "Not set" with Add in place of Edit', async () => {
    world.details[A] = business({ phone: null, address: null, googlePlace: null });

    await show();

    for (const title of ["Phone", "Address", "Google reviews"]) {
      expect(says(title)).toContain("Not set");
      expect(inRow(title, "Add")).toBeDefined();
      expect(inRow(title, "Edit")).toBeUndefined();
    }
    expect(inRow("Name", "Edit")).toBeDefined();
  });

  it('Given time zone America/Chicago, then the row says "Central Time, Chicago"', async () => {
    world.details[A] = business({ timeZone: "America/Chicago" });

    await show();

    expect(says("Time zone")).toContain("Central Time, Chicago");
  });

  it('Given 3 active techs, 1 turned off tech and 1 pending invite, then Team says "3 techs, 1 invite waiting" and Open Team links to `/team`', async () => {
    world.members = [
      owner(),
      tech("Carlos"),
      tech("Dani"),
      tech("Mike"),
      tech("Omar", { active: false }),
    ];

    await show();

    expect(says("Team")).toContain("3 techs, 1 invite waiting");
    expect(inRow("Team", "Open Team")?.getAttribute("href")).toBe("/team");
    expect(callsOf("listMembers")).toEqual([{ query: { businessId: A } }]);
    expect(callsOf("listInvites")).toEqual([{ query: { businessId: A } }]);
  });

  it("Given an expired invite beside a waiting one, then Team counts only the waiting one", async () => {
    world.invites = [invite(), invite({ id: EXPIRED, expired: true })];

    await show();

    expect(says("Team")).toContain("3 techs, 1 invite waiting");
  });

  it("Given only expired invites, then Team says nothing of invites", async () => {
    world.invites = [invite({ expired: true })];

    await show();

    expect(says("Team")).toContain("3 techs");
    expect(says("Team")).not.toMatch(/invite/i);
  });

  it("Given Techs and pay, then its line says the rules count for jobs closed from now on, not for new jobs", async () => {
    await show();

    expect(shown()).toContain("The rules for jobs closed from now on.");
    expect(shown()).not.toMatch(/every new job/i);
  });

  it('Given no techs and no invite, then Team says "No techs yet"', async () => {
    world.members = [owner()];
    world.invites = [];

    await show();

    expect(says("Team")).toContain("No techs yet");
    expect(inRow("Team", "Open Team")?.getAttribute("href")).toBe("/team");
  });

  it("Given the details are loading, then a loading state shows", async () => {
    const release = hold("getBusinessDetails");

    await show();
    const loading = shown();
    const rowWhileLoading = findRow("Name");
    await release();

    expect(loading).toMatch(/loading/i);
    expect(rowWhileLoading).toBeUndefined();
    expect(says("Name")).toContain("Bright Home Services");
  });

  it("Given the details fail, then Try again reads them again", async () => {
    world.failing.getBusinessDetails = failed("database_busy", 503);
    await show();
    const rowWhenFailed = findRow("Name");
    delete world.failing.getBusinessDetails;

    await press(named(document, "Try again"));

    expect(rowWhenFailed).toBeUndefined();
    expect(callsOf("getBusinessDetails")).toHaveLength(2);
    expect(says("Name")).toContain("Bright Home Services");
  });

  it.each([
    ["getBusinessSplit", "Tech share", "35% of each job, after parts"],
    ["listMembers", "Team", "3 techs, 1 invite waiting"],
    ["listInvites", "Team", "3 techs, 1 invite waiting"],
  ])(
    "Given the share or team read fails (%s), then only its row (%s) says it couldn't load, with Try again, and the other rows work",
    async (route, title, value) => {
      world.failing[route] = failed("database_busy", 503);
      await show();
      const when = says(title);
      const others = lists()
        .flatMap(([, titles]) => titles)
        // Tech share also reads the team: what it says then is in tech-share.dom.test.tsx.
        .filter((one) => one !== title && !(route === "listMembers" && one === "Tech share"))
        .map(says);
      await edit("Name");
      const nameOpened = isOpen("Name");
      await cancel("Name");
      delete world.failing[route];

      await press(inRow(title, "Try again"));

      expect(when).toMatch(/couldn['’]t load/i);
      expect(when).not.toContain(value);
      expect(others.length).toBeGreaterThanOrEqual(7);
      expect(others.join(" ")).not.toMatch(/couldn['’]t load/i);
      expect(nameOpened).toBe(true);
      expect(says(title)).toContain(value);
    },
  );
});

/** The Google row's radio cards: each radio with the card text around it. */
const cards = () =>
  [
    ...row("Google reviews").querySelectorAll<HTMLElement>('input[type="radio"], [role="radio"]'),
  ].map((radio) => ({
    radio,
    text: words(radio.closest("label") ?? radio),
    picked:
      radio instanceof HTMLInputElement
        ? radio.checked
        : radio.getAttribute("aria-checked") === "true",
  }));

describe("Google reviews, kept from the drawer", () => {
  const search = () => field("Google reviews", SEARCH);
  async function searchFor(text: string) {
    await type(search(), text);
    await wait(300);
    await settle();
  }
  async function openNotSet() {
    world.details[A] = business({ googlePlace: null });
    world.places = places;
    await show();
    await press(inRow("Google reviews", "Add"));
  }

  it("Given the Google row is open and 3 characters or more are typed, when 300 ms pass, then up to 5 places show as radio cards", async () => {
    await openNotSet();

    await type(search(), "Br");
    await wait(400);
    await type(search(), "Bright Home");
    await wait(200);
    const early = callsOf("suggestBusinessPlaces").length;
    await wait(100);
    await settle();

    expect(early).toBe(0);
    const asked = callsOf("suggestBusinessPlaces");
    expect(asked).toHaveLength(1);
    expect(asked[0]?.params).toEqual({ businessId: A });
    expect(asked[0]?.body?.text).toBe("Bright Home");
    expect(String(asked[0]?.body?.sessionToken)).toMatch(UUID);
    expect(cards()).toHaveLength(5);
    expect(cards()[0]?.text).toContain("Bright Home Services");
    expect(cards()[0]?.text).toContain("1910 Greenville Ave, Dallas, TX");
    expect(cards()[1]?.text).toContain("88 Oak Lawn Ave, Dallas, TX");
  });

  it("Given text is typed in the search and nothing is picked, when another Edit is pressed, then the row stays with the text; with the text emptied, the other opens", async () => {
    await openNotSet();
    await type(search(), "Bright Home");

    await edit("Name");
    const wasHeld = !isOpen("Name") && isOpen("Google reviews");
    const text = search().value;
    const said = says("Google reviews");
    await type(search(), "");
    const saidAfter = says("Google reviews");
    await edit("Name");

    expect(wasHeld).toBe(true);
    expect(text).toBe("Bright Home");
    expect(said).toContain("Save or cancel this first.");
    expect(saidAfter).not.toContain("Save or cancel this first.");
    expect(isOpen("Name")).toBe(true);
    expect(writes()).toEqual([]);
  });

  it("Given a picked place is on its way, then the search is read-only and another card can't be picked", async () => {
    await openNotSet();
    await searchFor("Bright Home");
    await press(cards()[1]?.radio);
    const release = hold("updateBusinessDetails");

    await save("Google reviews");
    const isReadOnly = search().readOnly;
    const off = cards().map((one) => one.radio.getAttribute("aria-disabled"));
    await press(cards()[0]?.radio);
    const picked = cards().map((one) => one.picked);
    await release();

    expect(isReadOnly).toBe(true);
    expect(new Set(off)).toEqual(new Set(["true"]));
    expect(picked.indexOf(true)).toBe(1);
  });

  it("Given two searches in one opening and one in the next, then the first two share a session token and the next opening has a new one", async () => {
    await openNotSet();
    await searchFor("Bright");
    await searchFor("Bright Home");
    await cancel("Google reviews");
    await press(inRow("Google reviews", "Add"));

    await searchFor("Bright Home");

    const tokens = callsOf("suggestBusinessPlaces").map((one) => one.body?.sessionToken);
    expect(tokens).toHaveLength(3);
    expect(tokens[1]).toBe(tokens[0]);
    expect(tokens[2]).not.toBe(tokens[0]);
  });

  it("Given shown places or a search error, when the text goes below 3 characters, then the cards and any error go away and nothing new is asked", async () => {
    await openNotSet();
    await searchFor("Bright Home");
    const before = cards().length;

    await searchFor("Br");
    const after = cards().length;
    world.failing.suggestBusinessPlaces = failed("maps_unavailable", 503);
    await searchFor("Bright Home Locks");
    const whenFailed = says("Google reviews");
    await searchFor("Br");

    expect(before).toBe(5);
    expect(after).toBe(0);
    expect(whenFailed).toMatch(/not available now/i);
    expect(says("Google reviews")).not.toMatch(/not available now/i);
    expect(callsOf("suggestBusinessPlaces")).toHaveLength(2);
  });

  it("Given a picked place, when Save is pressed, then only `{ googlePlace }` is sent", async () => {
    await openNotSet();
    await searchFor("Bright Home Services Dallas");
    await press(cards()[1]?.radio);

    await save("Google reviews");

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { googlePlace: places[1] } },
    ]);
    expect(isOpen("Google reviews")).toBe(false);
    expect(says("Google reviews")).toContain("Bright Home Services Plumbing");
  });

  it("Given a saved place, when Remove and Save are pressed, then `{ googlePlace: null }` is sent", async () => {
    await show();
    await edit("Google reviews");
    await press(inRow("Google reviews", "Remove"));

    await save("Google reviews");

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { googlePlace: null } },
    ]);
    expect(says("Google reviews")).toContain("Not set");
  });

  it("Given a saved place, when the row opens, then it is picked and nothing is searched", async () => {
    await show();

    await edit("Google reviews");
    await wait(400);

    const picked = cards().filter((card) => card.picked);
    expect(picked).toHaveLength(1);
    expect(picked[0]?.text).toContain("Bright Home Services, Dallas");
    expect(picked[0]?.text).toContain("1910 Greenville Ave, Dallas, TX");
    expect(callsOf("suggestBusinessPlaces")).toEqual([]);
  });

  it.each([
    [503, "maps_unavailable", /not available now/i],
    [429, "rate_limited", /too many searches/i],
  ])(
    "Given the search answers %i, then its line shows and Cancel still works",
    async (status, code, line) => {
      await openNotSet();
      world.failing.suggestBusinessPlaces = failed(code, status);
      await searchFor("Bright Home");
      const said = says("Google reviews");

      await cancel("Google reviews");

      expect(said).toMatch(line);
      expect(isOpen("Google reviews")).toBe(false);
      expect(says("Google reviews")).toContain("Not set");
      expect(writes()).toEqual([]);
    },
  );

  it("Given the search answered 503, when the row is canceled and the name is changed, then the name still saves", async () => {
    await openNotSet();
    world.failing.suggestBusinessPlaces = failed("maps_unavailable", 503);
    await searchFor("Bright Home");
    await cancel("Google reviews");
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");

    await save("Name");

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { name: "Bright Home Locks" } },
    ]);
    expect(isOpen("Name")).toBe(false);
  });

  it('Given the open row, when it shows, then the info line reads "No star page first. A Yelp link comes later."', async () => {
    await openNotSet();

    expect(says("Google reviews")).toContain("No star page first. A Yelp link comes later.");
  });

  it("Given a picked place, when Cancel is pressed, then nothing is sent", async () => {
    await openNotSet();
    await searchFor("Bright Home");
    await press(cards()[0]?.radio);

    await cancel("Google reviews");

    expect(writes()).toEqual([]);
    expect(says("Google reviews")).toContain("Not set");
  });
});

/** A tab by its name: a link or a `role="tab"`. */
const tab = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('a, [role="tab"]')].find((one) => words(one) === name);
const isPicked = (one: HTMLElement | undefined) =>
  one?.getAttribute("aria-current") === "page" || one?.getAttribute("aria-selected") === "true";

describe("Settings tabs (B324)", () => {
  it("Given `/settings`, when it opens, then the Business tab is picked and the business can be changed", async () => {
    await show();
    await edit("Name");

    expect(isPicked(tab("Business"))).toBe(true);
    expect(isPicked(tab("My account"))).toBe(false);
    expect(tab("My account")?.getAttribute("href")).toBe("/settings/account");
    expect(field("Name").value).toBe("Bright Home Services");
  });

  it('Given the page, then no "Business details" button or drawer is left', async () => {
    await show();
    await edit("Name");

    expect(isOpen("Name")).toBe(true);
    expect(named(document, "Business details")).toBeUndefined();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe("Preview", () => {
  it('Given the page, then "How it looks to a customer" shows the logo, name, phone and an example job of $300, hidden from screen readers', async () => {
    await show();

    const box = preview();

    expect(words(box)).toContain("Bright Home Services");
    expect(words(box)).toContain("214-555-0142");
    expect(words(box)).toContain("$300");
    expect(box?.querySelector("img")?.getAttribute("src")).toBe(world.logo?.url);
    const total = [...(box?.querySelectorAll("*") ?? [])].find((one) => words(one) === "$300");
    expect(total?.closest('[aria-hidden="true"]')).toBeTruthy();
  });

  it("Given no logo, then the preview shows the initials", async () => {
    world.logo = null;

    await show();

    expect(preview()?.querySelector("img")).toBeNull();
    expect(words(preview())).toContain("BH");
  });

  it.each([
    ["Name", "Bright Home Locks", "Bright Home Locks", "Bright Home Services"],
    ["Phone", "214-555-0188", "214-555-0188", "214-555-0142"],
  ])(
    "Given a name or phone is typed (%s), then the preview shows it before Save; given Cancel, then the saved one is back",
    async (title, typed, wanted, saved) => {
      await show();
      await edit(title);

      await type(field(title), typed);
      const before = words(preview());
      await cancel(title);

      expect(before).toContain(wanted);
      expect(before).not.toContain(saved);
      expect(words(preview())).toContain(saved);
      expect(writes()).toEqual([]);
    },
  );

  // That nothing scrolls sideways needs a real browser: tasks.md step 9 (900 and 390 px).
  it("Given a window under 900 px, then the preview is hidden", async () => {
    await show();
    const wide = preview();

    setWindowWidth(899);
    await settle();

    expect(wide).not.toBeNull();
    expect(preview()).toBeNull();
    expect(findRow("Name")).toBeDefined();
  });
});

describe("Permissions", () => {
  const WORKER = ["job.view_all", "team.manage"];

  it.each(["/settings/account", "/settings/help"])(
    "Given a person without `business.manage`, then the Business tab is not shown on My account and Help (%s)",
    async (path) => {
      auth.businesses = { [A]: WORKER };

      await show(path);

      expect(tab("Business")).toBeUndefined();
      expect(tab("My account")).toBeDefined();
      expect(tab("Help")).toBeDefined();
    },
  );

  it("Given a person without `business.manage`, then `/settings` opens My account, and no business is read", async () => {
    auth.businesses = { [A]: WORKER };

    await show("/settings");

    expect(tab("Business")).toBeUndefined();
    expect(isPicked(tab("My account"))).toBe(true);
    expect(shown()).toContain("marcus@example.com");
    expect(world.calls.map((one) => one.id)).toEqual(["getMyLogin"]);
  });

  it("Given `business.manage` but not `team.manage`, then Tech share and Team are not shown or read, and Settle-up day works", async () => {
    auth.businesses = { [A]: ["business.manage", "job.view_all"] };

    await show();
    await edit("Settle-up day");

    expect(isOpen("Settle-up day")).toBe(true);
    expect(findRow("Tech share")).toBeUndefined();
    expect(findRow("Team")).toBeUndefined();
    for (const route of ["getBusinessSplit", "listMembers", "listInvites"]) {
      expect(callsOf(route)).toEqual([]);
    }
  });

  it("Given `team.manage` only in another business, then Tech share and Team are not shown", async () => {
    auth.businesses = {
      [A]: ["business.manage", "job.view_all"],
      [B]: ["team.manage", "job.view_all"],
    };

    await show();

    expect(says("Name")).toContain("Bright Home Services");
    expect(findRow("Tech share")).toBeUndefined();
    expect(findRow("Team")).toBeUndefined();
    for (const route of ["getBusinessSplit", "listMembers", "listInvites"]) {
      expect(callsOf(route)).toEqual([]);
    }
  });

  it.each([
    ["the first", A, "Bright Home Services", ["business.manage", "team.manage", "job.view_all"]],
    ["the only one they manage", B, "Beta Doors", ["job.view_all"]],
  ])(
    "Given two businesses, then every read and save names the one shown (%s), never the other",
    async (_which, id, name, inA) => {
      auth.businesses = { [A]: inA, [B]: ["business.manage", "team.manage", "job.view_all"] };
      await show();
      const shownName = says("Name");
      await edit("Name");
      await type(field("Name"), "New Name");
      await save("Name");
      await edit("Tech share");
      await type(field("Tech share"), "45");

      await save("Tech share");

      expect(shownName).toContain(name);
      expect(writes().map((one) => one.id)).toEqual(["updateBusinessDetails", "setBusinessSplit"]);
      const asked = world.calls.map(
        (one) => one.input.params?.businessId ?? one.input.query?.businessId,
      );
      expect(new Set(asked)).toEqual(new Set([id]));
    },
  );
});
