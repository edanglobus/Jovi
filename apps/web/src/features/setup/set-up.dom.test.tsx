// Setup steps 1 and 2 (B322): the trade, then the business, for a signed-in person with no business.
// Spec: agent-os/specs/2026-12-23-0044-web-setup-first-steps. The retry, hold and one id lines are B275's
// (2026-12-19-0905-web-create-account). Real router, gate and session; how to find things on the page is
// in test/setup-pages.fake.tsx.
import { isUuidV7, tradePackKeys, tradePacks } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  atPath,
  atStep2,
  atStep3,
  B,
  BUSY,
  button,
  callsOf,
  fail,
  field,
  fillBusiness,
  findField,
  hasBusiness,
  hold,
  isOff,
  lines,
  logoPictures,
  main,
  NAME,
  nameOf,
  noteOf,
  open,
  openStep2,
  type Page,
  PHONE,
  PHONE_E164,
  pickedTrade,
  pickLogo,
  pickTrade,
  png,
  press,
  pressContinue,
  preview,
  reload,
  rowNames,
  screenWidth,
  settle,
  setUp,
  setupCalls,
  shown,
  shows,
  tearDown,
  trades,
  typeIn,
  until,
  words,
  world,
  writes,
  ZONE,
} from "../../../test/setup-pages.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

vi.setConfig({ testTimeout: 20_000 });

const RETRY = /try again/i;
const MAKE = ["createBusiness", "refresh", "updateBusinessDetails"];
const TRADE_NAMES = tradePackKeys.map((key) => tradePacks[key].name);
const PLUMBING_FIRST_SEVEN = [
  "Drain cleaning",
  "Leak repair",
  "Water heater",
  "Toilet repair",
  "Faucet or sink",
  "Sewer line",
  "Garbage disposal",
];
const idsSent = () => callsOf("createBusiness").map((one) => one.body.id);
const failed = () => until(() => expect(lines()).toMatch(RETRY));

beforeEach(setUp);
afterEach(tearDown);

describe("step 1, trade", () => {
  it.each(["/", "/setup", "/money"])(
    'Given a new owner with no business, when any page opens (%s), then the seven trades show in pack order with "Step 1 of 4", and no Back or Finish later',
    async (address) => {
      await open(address);

      await until(() => expect(trades().map(nameOf)).toEqual(TRADE_NAMES));

      expect(shown()).toContain("Step 1 of 4");
      expect(main()?.querySelector("h1")?.textContent).toBe("What kind of work do you do?");
      expect(pickedTrade()).toEqual([]);
      expect(button("Back")).toBeUndefined();
      expect(button("Finish later")).toBeUndefined();
      expect(document.querySelector("nav")).toBeNull();
    },
  );

  it('Given no pick, when Continue is pressed, then "Pick the work you do most." shows and the step stays', async () => {
    const page = await open("/setup");
    await until(() => expect(trades()).toHaveLength(7));

    await pressContinue();

    await shows("Pick the work you do most.");
    expect(page.path()).toBe("/setup");
    expect(trades()).toHaveLength(7);
  });

  it("Given a pick, when Continue is pressed, then step 2 opens with the trade and a UUIDv7 id in the address, and no API call is made", async () => {
    const page = await open("/");
    await pickTrade("Heating and air");

    await pressContinue();

    await atStep2(page);
    expect(page.search()).toEqual({ trade: "heating_and_air", businessId: expect.any(String) });
    expect(isUuidV7(String(page.search().businessId))).toBe(true);
    expect(world.calls).toEqual([]);
  });

  it("Given a trade is picked, then the preview shows that trade's first seven job types; before a pick it shows none; for Something else it says you add your own", async () => {
    await open("/");
    await until(() => expect(trades()).toHaveLength(7));
    const names = tradePackKeys.flatMap((key) => tradePacks[key].jobTypes.map((one) => one.name));

    const before = words(preview());
    await pickTrade("Plumbing");
    const plumbing = words(preview());
    await pickTrade("Something else");
    const other = words(preview());

    expect(names.filter((name) => name !== "Other" && before.includes(name))).toEqual([]);
    const places = PLUMBING_FIRST_SEVEN.map((name) => plumbing.indexOf(name));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((one, two) => one - two));
    expect(plumbing).not.toContain("Other");
    expect(other).toContain("You add your own in step 3.");
    expect(other).not.toContain("Drain cleaning");
  });

  it("Given the tiles, when the arrow keys are pressed, then the pick moves, as in any radio group", async () => {
    await open("/");
    await pickTrade("Locksmith");
    const key = async (name: string) => {
      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
        );
      });
      await settle();
    };
    act(() => trades()[0]?.focus());

    await key("ArrowDown");
    const next = pickedTrade();
    await key("ArrowUp");

    expect(trades()[0]?.closest('[role="radiogroup"]')).not.toBeNull();
    expect(next).toEqual(["Plumbing"]);
    expect(pickedTrade()).toEqual(["Locksmith"]);
  });
});

describe("step 2, business", () => {
  it("Given a name and phone, when typed, then the receipt preview shows them, with initials until there is a logo", async () => {
    await openStep2();
    const before = words(preview());

    await fillBusiness();

    const receipt = words(preview());
    expect(before).toContain("Your business");
    expect(receipt).toContain(NAME);
    expect(receipt).toContain(PHONE);
    expect(receipt).toContain("BH");
    expect(receipt).toContain("Thanks, Sarah.");
    expect(receipt).toContain("Drain cleaning");
    expect(receipt).toContain("$300");
    expect(shown()).toContain("Step 2 of 4");
    expect(main()?.querySelector("h1")?.textContent).toBe("What is your business called?");
    expect(button("Back")).toBeDefined();
    expect(button("Finish later")).toBeUndefined();
  });

  it.each([
    ["an empty name", "", PHONE, ["Business name"]],
    ["a name over 80 characters", "x".repeat(81), PHONE, ["Business name"]],
    ["a bad phone", NAME, "123", ["Business phone"]],
    ["an empty name and phone", " ", "", ["Business name", "Business phone"]],
  ])(
    "Given an empty name or a bad phone (%s), when Continue is pressed, then the line shows under each field and nothing is sent",
    async (_case, name, phone, wrong) => {
      const page = await openStep2();
      await fillBusiness(name, phone);

      await pressContinue();

      await until(() => expect(noteOf(field(wrong[0] ?? ""))).not.toBe(""));
      const invalid = ["Business name", "Business phone"].filter(
        (one) => field(one).getAttribute("aria-invalid") === "true",
      );
      expect(invalid).toEqual(wrong);
      for (const one of wrong) expect(noteOf(field(one))).not.toBe("");
      expect(world.calls).toEqual([]);
      expect(page.path()).toBe("/setup/business");
    },
  );

  it("Given good fields, when Continue is pressed, then `createBusiness` gets the id, name, browser zone, the picked trade and 35%, then the session is refreshed, then the phone is saved, then step 3 opens for that business", async () => {
    const page = await openStep2("Garage doors");
    const id = page.search().businessId;
    await fillBusiness();

    await pressContinue();

    await atStep3(page);
    expect(writes()).toEqual(MAKE);
    expect(callsOf("createBusiness")[0]?.body).toEqual({
      id,
      name: NAME,
      timeZone: ZONE,
      tradePack: "garage_doors",
      defaultTechPercent: 35,
    });
    expect(callsOf("updateBusinessDetails")[0]).toMatchObject({
      params: { businessId: id },
      body: { phone: PHONE_E164 },
    });
    expect(callsOf("updateBusinessDetails")[0]?.body).not.toHaveProperty("name");
    expect(page.search()).toEqual({ businessId: id });
    expect(rowNames()).toEqual(tradePacks.garage_doors.jobTypes.map((one) => one.name));
  });

  it.each([
    ["no zone", undefined],
    ["an offset, not a named zone", "+05:00"],
  ])(
    "Given the browser gives no named time zone (%s), when Continue is pressed, then the retry line shows and nothing is sent",
    async (_case, zone) => {
      await openStep2();
      await fillBusiness();
      vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
        timeZone: zone,
      } as unknown as Intl.ResolvedDateTimeFormatOptions);

      await pressContinue();

      await failed();
      expect(writes()).toEqual([]);
    },
  );

  it("Given Back is pressed, when Continue brings step 2 again, then the name, phone and picked logo are still there", async () => {
    const page = await openStep2();
    await fillBusiness();
    await pickLogo(png());

    await press("Back");
    await until(() => expect(pickedTrade()).toEqual(["Plumbing"]));
    await pressContinue();

    await atStep2(page);
    expect(field("Business name").value).toBe(NAME);
    expect(field("Business phone").value).toBe(PHONE);
    expect(logoPictures(preview())).toHaveLength(1);
  });

  it.each([
    ["createBusiness", "network"],
    ["createBusiness", "lost"],
    ["createBusiness", BUSY],
    ["updateBusinessDetails", BUSY],
    ["updateBusinessDetails", "lost"],
  ] as const)(
    "Given a failed save (%s, %o), when Continue is pressed again, then the same id is sent and one business exists, not two",
    async (route, failure) => {
      const page = await openStep2();
      await fillBusiness();
      fail(route, failure);
      await pressContinue();
      await failed();
      const typed = [field("Business name").value, field("Business phone").value];

      await pressContinue();

      await atStep3(page);
      expect(typed).toEqual([NAME, PHONE]);
      expect(idsSent()).toHaveLength(2);
      expect(new Set(idsSent()).size).toBe(1);
      expect(Object.keys(world.businesses)).toEqual([idsSent()[0]]);
      expect(world.businesses[String(idsSent()[0])]?.details.phone).toBe(PHONE_E164);
    },
  );

  it("Given a failed save, when the page is reloaded and Continue is pressed, then the same id is sent", async () => {
    const page = await openStep2();
    await fillBusiness();
    fail("createBusiness", "lost");
    await pressContinue();
    await failed();

    const again = await reload(page);
    await atStep2(again);
    await fillBusiness();
    await pressContinue();

    await atStep3(again);
    expect(idsSent()).toHaveLength(2);
    expect(new Set(idsSent()).size).toBe(1);
    expect(Object.keys(world.businesses)).toHaveLength(1);
  });

  it.each([
    ["Back", () => press("Back")],
    ["the browser's back button", (page: Page) => page.browserBack()],
  ])(
    "Given the answer of `createBusiness` was lost, when the owner goes back (%s), reloads and goes on, then the same id is sent and one business exists, not two",
    async (_case, goBack) => {
      const page = await openStep2();
      await fillBusiness();
      fail("createBusiness", "lost");
      await pressContinue();
      await failed();
      await goBack(page);
      await until(() => expect(trades()).toHaveLength(7));
      await until(() => expect(page.href()).toContain(String(idsSent()[0])));

      const again = await reload(page);
      await pickTrade("Plumbing");
      await pressContinue();
      await atStep2(again);
      await fillBusiness();
      await pressContinue();

      await atStep3(again);
      expect(idsSent()).toHaveLength(2);
      expect(new Set(idsSent()).size).toBe(1);
      expect(Object.keys(world.businesses)).toHaveLength(1);
    },
  );

  it("Given the business was saved with another name on an earlier try, when Continue is pressed, then the typed name is sent with the phone", async () => {
    const page = await openStep2();
    await fillBusiness("Brite Home");
    fail("createBusiness", "lost");
    await pressContinue();
    await failed();
    await typeIn(field("Business name"), NAME);

    await pressContinue();

    await atStep3(page);
    expect(callsOf("updateBusinessDetails").map((one) => one.body)).toEqual([
      { name: NAME, phone: PHONE_E164 },
    ]);
  });

  it("Given `business_limit_reached`, then its line shows", async () => {
    const page = await openStep2();
    await fillBusiness();
    fail("createBusiness", { status: 409, code: "business_limit_reached" });

    await pressContinue();

    await until(() =>
      expect(lines()).toContain("This account already owns the most businesses it can have."),
    );
    expect(lines()).not.toMatch(RETRY);
    expect(writes()).toEqual(["createBusiness"]);
    expect(page.path()).toBe("/setup/business");
  });

  it("Given `business_id_taken`, then the retry line shows and the next try has a new id", async () => {
    const page = await openStep2();
    const first = String(page.search().businessId);
    hasBusiness(first);
    world.members = {};
    for (const one of Object.values(world.businesses)) one.ownerId = "someone-else";
    await fillBusiness();

    await pressContinue();
    await failed();
    const second = String(page.search().businessId);
    await pressContinue();

    await atStep3(page);
    expect(second).not.toBe(first);
    expect(isUuidV7(second)).toBe(true);
    expect(idsSent()).toEqual([first, second]);
    expect(page.search()).toEqual({ businessId: second });
  });

  it("Given the business was made and the phone failed, then the page stays with no Back, and the browser's back button does not show the trades", async () => {
    const page = await openStep2();
    await fillBusiness();
    fail("updateBusinessDetails", BUSY);
    await pressContinue();
    await failed();
    const back = button("Back");

    await page.browserBack();

    expect(back).toBeUndefined();
    expect(trades()).toEqual([]);
    expect(field("Business name").value).toBe(NAME);
  });

  it("Given the refresh failed after the business was made, when a later timed refresh puts it in the token, then the page stays, and Continue saves the phone", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const page = await open("/", { webSession: { refresh: [422, 503, 200] } });
    await pickTrade("Plumbing");
    await pressContinue();
    await atStep2(page);
    await fillBusiness();
    await pressContinue();
    await failed();
    expect(callsOf("updateBusinessDetails")).toEqual([]);

    // The remembered session's own refresh, a minute before the token ends.
    await act(async () => void (await vi.advanceTimersByTimeAsync(3600 * 1000)));
    expect(field("Business name").value).toBe(NAME);
    await pressContinue();

    await atStep3(page);
    expect(new Set(idsSent()).size).toBe(1);
    expect(callsOf("updateBusinessDetails")).toHaveLength(1);
  });

  it("Given a save is running, when Continue is pressed again, then no second call is made", async () => {
    const page = await openStep2();
    await fillBusiness();
    const release = hold("createBusiness");

    await pressContinue();
    await act(async () => button("Continue")?.click());
    await act(async () => main()?.querySelector("form")?.requestSubmit());
    release();

    await atStep3(page);
    expect(writes()).toEqual(MAKE);
  });

  it.each([
    ["no trade", `businessId=${A}`],
    ["an unknown one", `trade=wizard&businessId=${A}`],
  ])(
    "Given a step 2 link with no trade or an unknown one (%s), then step 1 shows",
    async (_, query) => {
      await open(`/setup/business?${query}`);

      await until(() => expect(trades()).toHaveLength(7));

      expect(shown()).toContain("Step 1 of 4");
      expect(findField("Business name")).toBeUndefined();
    },
  );

  it("Given a step 2 link with a trade and no id, then step 2 shows and a new UUIDv7 is sent", async () => {
    const page = await open("/setup/business?trade=plumbing");
    await atStep2(page);
    await fillBusiness();

    await pressContinue();

    await atStep3(page);
    expect(isUuidV7(String(idsSent()[0]))).toBe(true);
  });
});

describe("another trade after the business exists", () => {
  /** The first try made the business, but its answer got lost; then the owner picks Plumbing. */
  async function pickAnotherTrade(first: string): Promise<Page> {
    const page = await openStep2(first);
    await fillBusiness();
    fail("createBusiness", "lost");
    await pressContinue();
    await failed();
    await press("Back");
    await pickTrade("Plumbing");
    await pressContinue();
    await atStep2(page);
    await pressContinue();
    await atStep3(page);
    return page;
  }

  it('Given the answer of `createBusiness` was lost, when the owner goes Back, picks Plumbing and presses Continue, then the same id is sent, and step 3 shows the job types the API answered with "Your business was already saved with the Locksmith job list."', async () => {
    await pickAnotherTrade("Locksmith");

    expect(new Set(idsSent()).size).toBe(1);
    expect(callsOf("createBusiness").map((one) => one.body.tradePack)).toEqual([
      "locksmith",
      "plumbing",
    ]);
    expect(rowNames()).toEqual(tradePacks.locksmith.jobTypes.map((one) => one.name));
    expect(shown()).toContain("Your business was already saved with the Locksmith job list.");
  });

  it("Given the first pick was Something else, when Plumbing is sent on the retry, then step 3 shows the plumbing job types and no such line", async () => {
    await pickAnotherTrade("Something else");

    expect(new Set(idsSent()).size).toBe(1);
    expect(rowNames()).toEqual(tradePacks.plumbing.jobTypes.map((one) => one.name));
    expect(shown()).not.toContain("already saved with");
  });
});

describe("look and size", () => {
  it("Given a page under 900 px, then the preview is hidden (also at 390 px)", async () => {
    await openStep2();
    await until(() => expect(preview()).not.toBeNull());

    for (const width of [899, 390]) {
      act(() => screenWidth.resize(width));
      expect(preview(), `${width} px`).toBeNull();
    }
    act(() => screenWidth.resize(900));

    expect(preview()).not.toBeNull();
  });

  // Assumed: the gate's page is the default place of a route's page file, `routes/pages/setup.ts`.
  it("Given setup's file can't load, then the page's error view with Try again shows, not a blank page", async () => {
    vi.doMock("../../routes/pages/setup", () => {
      throw new TypeError("Failed to fetch dynamically imported module: /assets/setup-abc.js");
    });
    const tab = (await import("../../../test/auth.fake")).memoryStorage();
    // It reloaded a moment ago, so it must not do so again.
    tab.setItem("jovi.page-reload", String(Date.now()));
    const page = await open("/", { tab, signedOut: true });
    await page.logIn();

    await until(() => expect(button("Try again")).toBeDefined());

    expect(shown()).toContain("Something went wrong");
    vi.doUnmock("../../routes/pages/setup");
  });
});

describe("permissions", () => {
  it.each([
    ["`/setup`", "/setup"],
    [
      "step 2 with a business the token does not hold",
      `/setup/business?trade=plumbing&businessId=${B}`,
    ],
    ["step 3 with a business the token does not hold", `/setup/job-types?businessId=${B}`],
  ])(
    "Given a person with a business, when they open %s, then Today shows and no call is made",
    async (_case, address) => {
      hasBusiness(A);
      const page = await open(address);
      await atPath(page, "/");
      await settle();

      // The step is there for its own business.
      await act(
        async () => void (await page.router.navigate({ href: `/setup/business?businessId=${A}` })),
      );

      expect(setupCalls().filter((one) => one.params.businessId !== A)).toEqual([]);
      await atStep2(page);
    },
  );

  it("Given a member without `business.manage`, when step 2 or 3 opens, then Today shows and no call is made", async () => {
    hasBusiness(A);
    hasBusiness(B, {}, [], ["job.create", "job.view_all"]);
    const page = await open(`/setup/business?businessId=${B}`);

    await atPath(page, "/");
    await act(
      async () => void (await page.router.navigate({ href: `/setup/job-types?businessId=${B}` })),
    );
    await atPath(page, "/");

    expect(setupCalls()).toEqual([]);
    await act(
      async () => void (await page.router.navigate({ href: `/setup/business?businessId=${A}` })),
    );
    await atStep2(page);
  });

  it('Given a tech, when step 2 or 3 opens, then "use the phone app" shows and no call is made', async () => {
    hasBusiness(A, {}, [], ["job.create"]);
    const page = await open(`/setup/business?businessId=${A}`);

    await shows("Technicians use the");

    expect(page.router.routesByPath).toHaveProperty(["/setup/business"]);
    expect(setupCalls()).toEqual([]);
  });

  it.each(["/setup", "/setup/business?trade=plumbing", `/setup/job-types?businessId=${A}`])(
    "Given a signed out person, when a setup address opens (%s), then log in shows",
    async (address) => {
      const page = await open(address, { signedOut: true });

      await atPath(page, "/log-in");

      expect(page.router.routesByPath).toHaveProperty([address.split("?")[0] ?? ""]);
      expect(world.calls).toEqual([]);
    },
  );

  it("Given the session ends in setup, then nothing typed is left for the next person", async () => {
    const page = await openStep2();
    await fillBusiness();
    await page.logOut();
    await atPath(page, "/log-in");

    world.userId = "user-2";
    await page.logIn();
    await act(async () => void (await page.router.navigate({ href: "/setup" })));
    await until(() => expect(trades()).toHaveLength(7));
    const picked = pickedTrade();
    await pickTrade("Electrical");
    await pressContinue();
    await atStep2(page);

    expect(picked).toEqual([]);
    expect(field("Business name").value).toBe("");
    expect(field("Business phone").value).toBe("");
    expect(isOff(button("Continue"))).toBe(false);
  });

  it("Given the person changes during `createBusiness`, then no later step is sent and the next person starts at step 1", async () => {
    const page = await openStep2();
    await fillBusiness();
    const release = hold("createBusiness");
    await pressContinue();
    await until(() => expect(callsOf("createBusiness")).toHaveLength(1));

    await page.logOut();
    await atPath(page, "/log-in");
    world.userId = "user-2";
    await page.logIn();
    await act(async () => void (await page.router.navigate({ href: "/setup" })));
    await until(() => expect(trades()).toHaveLength(7));
    await act(async () => release());
    await settle();

    expect(setupCalls().map((one) => [one.id, one.userId])).toEqual([["createBusiness", "user-1"]]);
    expect(page.path()).toBe("/setup");
    expect(pickedTrade()).toEqual([]);
    expect(lines()).toBe("");
  });

  it("Given the last person's step 2 address, when the next person opens it and saves, then nothing typed shows, and they get a business of their own with a new id", async () => {
    const page = await openStep2();
    const address = page.href();
    await fillBusiness();
    fail("createBusiness", "lost");
    await pressContinue();
    await failed();
    const [first] = idsSent();
    await page.logOut();
    await atPath(page, "/log-in");
    world.userId = "user-2";
    await page.logIn();
    const next = await reload({ ...page, href: () => address });
    await atStep2(next);
    const typed = [field("Business name").value, field("Business phone").value];
    await fillBusiness("Second Home", PHONE);

    await pressContinue();
    await failed();
    await pressContinue();

    await atStep3(next);
    expect(typed).toEqual(["", ""]);
    expect(next.search().businessId).not.toBe(first);
    expect(world.businesses[String(first)]).toMatchObject({
      ownerId: "user-1",
      details: { name: NAME, phone: null },
    });
    expect(world.businesses[String(next.search().businessId)]).toMatchObject({
      ownerId: "user-2",
      details: { name: "Second Home" },
    });
  });
});
