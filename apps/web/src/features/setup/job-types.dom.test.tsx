// Setup step 3 (B322): the ticked job types and their usual prices, what Continue saves and in which
// order, and the ways out. Spec: agent-os/specs/2026-12-23-0044-web-setup-first-steps. The business pick
// is B291's, the confirm B488's. Real router, gate and session; how to find things on the page is in
// test/setup-pages.fake.tsx.
import { tradePacks } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  atPath,
  atStep2,
  atStep3,
  B,
  BUSY,
  businessOf,
  button,
  C,
  callsOf,
  type Failure,
  fail,
  field,
  fillBusiness,
  hasBusiness,
  hold,
  isOff,
  isTicked,
  jobType,
  lines,
  main,
  nameOf,
  newNameField,
  offered,
  open,
  openStep2,
  openStep3,
  type Page,
  pictureTypes,
  press,
  pressContinue,
  preview,
  prices,
  reload,
  row,
  rowLines,
  rowNames,
  rows,
  settle,
  setUp,
  setupCalls,
  shown,
  shows,
  step3,
  tearDown,
  tick,
  trades,
  typeIn,
  typeNamed,
  typePrice,
  until,
  words,
  world,
  writes,
} from "../../../test/setup-pages.fake";
import { en } from "../../i18n/en";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

vi.setConfig({ testTimeout: 20_000 });

const RETRY = /try again/i;
const CONFIRM = "confirmGetStartedSetup";
const ADD = "+ Add your own";
const NAMES = pictureTypes().map((one) => one.name);
const atInvite = (page: Page) => atPath(page, "/setup/invite");
const failed = () => until(() => expect(lines()).toMatch(RETRY));
/** Presses "+ Add your own" and types the name. */
async function addOwn(name: string) {
  await press(ADD);
  await typeIn(newNameField(), name);
}

beforeEach(setUp);
afterEach(tearDown);

describe("step 3, jobs and prices", () => {
  it('Given a business, then its live job types show ticked, in order, with their prices, "Step 3 of 4", and no sidebar or tech share', async () => {
    await openStep3();

    expect(rowNames()).toEqual(NAMES);
    expect(rows().every(isTicked)).toBe(true);
    expect(prices("Drain cleaning")).toEqual(["120", "250"]);
    expect(prices("Water heater")).toEqual(["900", "1800"]);
    expect(prices("Toilet repair")).toEqual(["", ""]);
    expect(shown()).toContain("Step 3 of 4");
    expect(main()?.querySelector("h1")?.textContent).toBe("Check your jobs and prices");
    expect(document.querySelector("nav")).toBeNull();
    expect(shown()).not.toMatch(/tech share/i);
    expect(callsOf("listJobTypePercents")).toEqual([]);
  });

  it("Given a job type is unticked, when Continue is pressed, then it is archived after every price and new row is saved, and New job no longer offers it", async () => {
    const page = await openStep3();
    const sewer = typeNamed(A, "Sewer line").id;
    await tick("Sewer line");
    await typePrice("Toilet repair", "from", "80");
    await addOwn("Gas line");

    await pressContinue();

    await atInvite(page);
    expect(writes()).toEqual(["editJobType", "addJobType", "archiveJobType", CONFIRM]);
    expect(callsOf("archiveJobType")[0]?.params.jobTypeId).toBe(sewer);
    expect(offered(A)).toEqual([...NAMES.filter((name) => name !== "Sewer line"), "Gas line"]);
  });

  it("Given no prices, then Continue works", async () => {
    const page = await openStep3([jobType("Drain cleaning"), jobType("Leak repair")]);

    await pressContinue();

    await atInvite(page);
    expect(lines()).toBe("");
  });

  it("Given from above to, then the line shows and nothing is sent", async () => {
    const page = await openStep3();
    await typePrice("Leak repair", "from", "500");
    await typePrice("Toilet repair", "from", "abc");

    await pressContinue();

    await until(() =>
      expect(rowLines("Leak repair")).toContain("The lowest price must not be above the highest."),
    );
    // Every wrong row at once.
    expect(rowLines("Toilet repair")).toContain("Enter prices in dollars, like 95 or 95.50.");
    expect(rowLines("Drain cleaning")).toBe("");
    expect(writes()).toEqual([]);
    expect(page.path()).toBe("/setup/job-types");
  });

  it("Given an unticked row with a bad price, when Continue is pressed, then the row is not checked and only archived", async () => {
    const page = await openStep3();
    await typePrice("Leak repair", "from", "abc");
    await tick("Leak repair");

    await pressContinue();

    await atInvite(page);
    expect(writes()).toEqual(["archiveJobType", CONFIRM]);
  });

  it("Given an unticked row with a bad price, when it is ticked again, then its typed prices are back", async () => {
    await openStep3();
    await typePrice("Leak repair", "from", "abc");

    await tick("Leak repair");
    const hidden = prices("Leak repair");
    await tick("Leak repair");

    expect(hidden).toEqual([undefined, undefined]);
    expect(prices("Leak repair")).toEqual(["abc", "400"]);
  });

  it('Given "$120" and "$250" typed, when Continue is pressed, then that type is saved with 12000 and 25000 cents and only the fields that changed', async () => {
    const page = await openStep3();
    const [toilet, leak] = [typeNamed(A, "Toilet repair").id, typeNamed(A, "Leak repair").id];
    await typePrice("Toilet repair", "from", "$120");
    await typePrice("Toilet repair", "to", "$250");
    await typePrice("Leak repair", "to", "$450");

    await pressContinue();

    await atInvite(page);
    // In row order.
    expect(callsOf("editJobType").map(({ params, body }) => [params.jobTypeId, body])).toEqual([
      [leak, { businessId: A, priceMaxCents: 45_000 }],
      [toilet, { businessId: A, priceMinCents: 12_000, priceMaxCents: 25_000 }],
    ]);
  });

  it("Given Add your own, then a ticked row with a focused name field shows; when Continue is pressed, then it is added once, also after a retry", async () => {
    const page = await openStep3();
    await press(ADD);
    const added = rows().at(-1);
    const focused = document.activeElement;
    const focusedName = focused && nameOf(focused);
    await typeIn(newNameField(), "Gas line");
    await typePrice("Gas line", "from", "$80");
    fail("addJobType", "lost");
    await pressContinue();
    await until(() => expect(lines()).not.toBe(""));

    await pressContinue();

    await atInvite(page);
    expect(added && isTicked(added)).toBe(true);
    expect(added?.contains(focused)).toBe(true);
    expect(focusedName).toBe("Job type name");
    const [first, second] = callsOf("addJobType");
    expect(first?.body).toEqual({
      businessId: A,
      name: "Gas line",
      icon: "wrench",
      durationMinutes: 60,
      priceMinCents: 8000,
      priceMaxCents: null,
    });
    expect(second?.key).toBe(first?.key);
    expect(offered(A).filter((name) => name === "Gas line")).toHaveLength(1);
  });

  it("Given an added row that was saved but its answer got lost, when its name is changed and Continue is pressed, then that row is renamed, not added twice", async () => {
    const page = await openStep3();
    await addOwn("Gas line");
    fail("addJobType", "lost");
    await pressContinue();
    await failed();
    await typeIn(newNameField(), "Gas line repair");

    await pressContinue();
    await shows("Your job types changed. Check them and press Continue again.");
    const shownNames = rowNames();
    await pressContinue();

    await atInvite(page);
    expect(shownNames).toEqual([...NAMES, "Gas line repair"]);
    expect(offered(A)).toEqual([...NAMES, "Gas line repair"]);
  });

  /** An add the API kept, but its answer got lost. */
  async function loseAnAdd() {
    const page = await openStep3();
    await addOwn("Gas line");
    fail("addJobType", "lost");
    await pressContinue();
    await failed();
    return page;
  }

  it.each([
    ["unticked", () => tick("Gas line")],
    ["emptied", () => typeIn(newNameField(), "")],
  ])(
    "Given an added row that was saved but its answer got lost, when it is %s and Continue is pressed, then it is archived",
    async (_case, drop) => {
      const page = await loseAnAdd();
      await drop();

      await pressContinue();

      await atInvite(page);
      expect(callsOf("addJobType")).toHaveLength(1);
      expect(callsOf("archiveJobType")).toHaveLength(1);
      expect(offered(A)).toEqual(NAMES);
    },
  );

  it("Given an added row that never reached the API, when it is unticked and a new row gets its name, then the new one stays", async () => {
    const page = await openStep3();
    await addOwn("Gas line");
    fail("addJobType", "network");
    await pressContinue();
    await failed();
    await tick("Gas line");
    await addOwn("Gas line");

    await pressContinue();

    await atInvite(page);
    expect(callsOf("archiveJobType")).toEqual([]);
    expect(offered(A)).toEqual([...NAMES, "Gas line"]);
  });

  it("Given a lost add that is unticked, when the list can't be read, then the step stays, and the next Continue archives it", async () => {
    const page = await loseAnAdd();
    await tick("Gas line");
    fail("listJobTypes", BUSY);

    await pressContinue();
    await failed();
    const path = page.path();
    await pressContinue();

    await atInvite(page);
    expect(path).toBe("/setup/job-types");
    expect(offered(A)).toEqual(NAMES);
  });

  it("Given an added row that is empty or unticked, when Continue is pressed, then it is skipped", async () => {
    const page = await openStep3();
    await press(ADD);
    await addOwn("Gas line");
    await tick("Gas line");

    await pressContinue();

    await atInvite(page);
    expect(writes()).toEqual([CONFIRM]);
  });

  it("Given Something else, then the list opens with one empty row", async () => {
    await openStep3([]);

    expect(rowNames()).toEqual([""]);
    expect(rows().every(isTicked)).toBe(true);
    expect(newNameField().value).toBe("");
  });

  it.each([
    ["every row is unticked", () => pictureTypes().slice(0, 2), ["Drain cleaning", "Leak repair"]],
    ["the only row is empty", () => [], []],
  ])(
    'Given no ticked row with a name (%s), when Continue is pressed, then "Pick at least one job type." shows and nothing is sent',
    async (_case, types, untick) => {
      const page = await openStep3(types());
      for (const name of untick) await tick(name);

      await pressContinue();

      await shows("Pick at least one job type.");
      expect(writes()).toEqual([]);
      expect(page.path()).toBe("/setup/job-types");
    },
  );

  it("Given the third call fails, when Continue is pressed again, then only what is not saved yet is sent, and archived rows are gone from the list", async () => {
    const page = await openStep3();
    const sewer = typeNamed(A, "Sewer line").id;
    await typePrice("Toilet repair", "from", "80");
    await tick("Faucet or sink");
    await tick("Sewer line");
    const release = hold("archiveJobType");
    await pressContinue();
    await until(() => expect(callsOf("archiveJobType")).toHaveLength(1));
    // The first archive is on its way: the next one, the third call, fails.
    fail("archiveJobType", BUSY);
    release();
    await failed();
    const left = rowNames();

    await pressContinue();

    await atInvite(page);
    expect(left).toEqual(NAMES.filter((name) => name !== "Faucet or sink"));
    expect(writes()).toEqual([
      "editJobType",
      "archiveJobType",
      "archiveJobType",
      "archiveJobType",
      CONFIRM,
    ]);
    expect(callsOf("archiveJobType").at(-1)?.params.jobTypeId).toBe(sewer);
  });

  it("Given a price edit answers a new id, as jobs use the type, when the row is changed again after a failure, then the new id is used", async () => {
    const page = await openStep3();
    const old = typeNamed(A, "Toilet repair").id;
    world.inUse.add(old);
    await typePrice("Toilet repair", "from", "80");
    await addOwn("Gas line");
    fail("addJobType", BUSY);
    await pressContinue();
    await failed();
    await typePrice("Toilet repair", "from", "90");

    await pressContinue();

    await atInvite(page);
    const ids = callsOf("editJobType").map((one) => one.params.jobTypeId);
    expect(ids).toEqual([old, typeNamed(A, "Toilet repair").id]);
    expect(ids[1]).not.toBe(old);
    expect(typeNamed(A, "Toilet repair").priceMinCents).toBe(9000);
  });

  it("Given a name that is taken, then the line shows on that row and typed values stay", async () => {
    const page = await openStep3();
    await addOwn("Boiler");
    await typeIn(newNameField(), "leak repair");
    await typePrice("leak repair", "from", "70");

    await pressContinue();

    await until(() => expect(rowLines("leak repair")).toContain("Another job type has this name."));
    expect(prices("leak repair")).toEqual(["70", ""]);
    expect(rowLines("Leak repair")).toBe("");
    expect(callsOf(CONFIRM)).toEqual([]);
    expect(page.path()).toBe("/setup/job-types");
  });

  it("Given a job type changed somewhere else, when Continue answers 404, then the list is read again with a line that says so", async () => {
    const page = await openStep3();
    await typePrice("Toilet repair", "from", "80");
    await typePrice("Faucet or sink", "from", "90");
    const business = businessOf(A);
    business.types = business.types.filter((one) => one.name !== "Toilet repair");
    const reads = callsOf("listJobTypes").length;

    await pressContinue();

    await shows("Your job types changed. Check them and press Continue again.");
    expect(callsOf("listJobTypes").length).toBeGreaterThan(reads);
    expect(rowNames()).toEqual(NAMES.filter((name) => name !== "Toilet repair"));
    expect(prices("Faucet or sink")).toEqual(["90", ""]);
    expect(page.path()).toBe("/setup/job-types");
    await pressContinue();
    await atInvite(page);
    expect(typeNamed(A, "Faucet or sink").priceMinCents).toBe(9000);
  });

  it("Given rows are typed, when the owner goes Back and on again, then they are still there; after a reload the saved ones show", async () => {
    const page = await openStep3();
    await typePrice("Toilet repair", "from", "80");
    await tick("Sewer line");
    await addOwn("Gas line");

    await press("Back");
    await atStep2(page);
    await pressContinue();

    await atStep3(page, NAMES.length + 1);
    expect(prices("Toilet repair")).toEqual(["80", ""]);
    expect(isTicked(row("Sewer line"))).toBe(false);
    expect(rowNames().at(-1)).toBe("Gas line");
    const again = await reload(page);
    await atStep3(again, NAMES.length);
    expect(rowNames()).toEqual(NAMES);
    expect(prices("Toilet repair")).toEqual(["", ""]);
    expect(rows().every(isTicked)).toBe(true);
    expect(writes()).toEqual([]);
  });

  it('Given ticks and prices change, then the preview\'s chips and "You usually charge" line follow; a wrong price shows no such line', async () => {
    await openStep3();
    const says = () => words(preview());
    const start = says();

    await typePrice("Leak repair", "to", "$450");
    const touched = says();
    await typePrice("Leak repair", "from", "abc");
    const wrong = says();
    await tick("Drain cleaning");
    const unticked = says();

    expect(start).toContain("Drain cleaning");
    expect(start).toContain("Water heater");
    expect(start).not.toContain("Toilet repair");
    expect(start).toContain("More");
    expect(start).toContain("You usually charge $120 to $250");
    expect(touched).toContain("You usually charge $150 to $450");
    expect(wrong).not.toContain("You usually charge");
    expect(unticked).not.toContain("Drain cleaning");
    expect(unticked).toContain("Toilet repair");
  });

  it("Given a reload on step 3, then step 3 shows the same business", async () => {
    hasBusiness(A);
    hasBusiness(B, { name: "Beta Doors" }, [jobType("Beta door")]);
    const page = await open(step3(B));
    await atStep3(page, 1);

    const again = await reload(page);

    await atStep3(again, 1);
    expect(rowNames()).toEqual(["Beta door"]);
    expect(again.search()).toEqual({ businessId: B });
    expect(callsOf("listJobTypes").every((one) => one.query.businessId === B)).toBe(true);
  });

  it("Given loading or a failed read, then the loading or error state shows and Continue is off", async () => {
    hasBusiness(A);
    const release = hold("listJobTypes");
    fail("listJobTypes", BUSY);
    await open(step3(A));

    await until(() => expect(main()?.querySelector('[role="status"]')).toBeTruthy());
    const whileLoading = isOff(button("Continue"));
    release();
    await until(() => expect(button("Try again")).toBeDefined());

    expect(whileLoading).toBe(true);
    expect(isOff(button("Continue"))).toBe(true);
    expect(rows()).toEqual([]);
    await press("Try again");
    await until(() => expect(rowNames()).toEqual(NAMES));
    expect(isOff(button("Continue"))).toBe(false);
  });

  it("Given a save is running, when Continue is pressed again, then no second call is made", async () => {
    const page = await openStep3();
    await typePrice("Toilet repair", "from", "80");
    const release = hold("editJobType");

    await pressContinue();
    await act(async () => button("Continue")?.click());
    release();

    await atInvite(page);
    expect(writes()).toEqual(["editJobType", CONFIRM]);
  });
});

describe("leaving step 3", () => {
  it("Given everything is saved, when Continue is pressed, then `confirmGetStartedSetup` is sent last and `/setup/invite` opens for the same business", async () => {
    const page = await openStep3();
    await typePrice("Toilet repair", "from", "80");
    await tick("Sewer line");

    await pressContinue();

    await atInvite(page);
    expect(writes()).toEqual(["editJobType", "archiveJobType", CONFIRM]);
    expect(callsOf(CONFIRM)[0]?.body).toEqual({ businessId: A });
    expect(page.search()).toEqual({ businessId: A });
  });

  it.each([
    ["answers", undefined],
    ["answers 403", { status: 403, code: "permission_denied" }],
    ["answers 503", BUSY],
    ["fails on the network", "network"],
  ] as [string, Failure | undefined][])(
    "Given nothing changed, when Continue is pressed and the confirm %s, then only the confirm is sent and the invite opens",
    async (_case, failure) => {
      const page = await openStep3();
      if (failure) fail(CONFIRM, failure);

      await pressContinue();

      await atInvite(page);
      expect(writes()).toEqual([CONFIRM]);
    },
  );

  it("Given the confirm takes over 5 seconds, then the invite still opens", async () => {
    const page = await openStep3();
    hold(CONFIRM);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    await pressContinue();
    await act(async () => void (await vi.advanceTimersByTimeAsync(4900)));
    const early = page.path();
    await act(async () => void (await vi.advanceTimersByTimeAsync(200)));
    vi.useRealTimers();

    expect(early).toBe("/setup/job-types");
    await atInvite(page);
    expect(callsOf(CONFIRM)).toHaveLength(1);
  });

  it("Given a job type that fails to save, then no confirm is sent and the step stays", async () => {
    const page = await openStep3();
    await typePrice("Toilet repair", "from", "80");
    fail("editJobType", BUSY);

    await pressContinue();

    await failed();
    expect(writes()).toEqual(["editJobType"]);
    expect(page.path()).toBe("/setup/job-types");
    expect(prices("Toilet repair")).toEqual(["80", ""]);
  });

  it("Given Finish later, then Today opens with the Get started card and no write is sent", async () => {
    const page = await openStep3();
    await typePrice("Toilet repair", "from", "80");
    await tick("Sewer line");

    await press("Finish later");

    await atPath(page, "/");
    await shows("Get started");
    expect(writes()).toEqual([]);
  });
});

describe("own business (B291)", () => {
  it.each([
    ["not in the token", C, 1],
    ["in the token without `business.manage`", B, 1],
    ["not a uuid, with two businesses", `${B.slice(0, -1)}x`, 2],
  ])(
    "Given `businessId` is %s, when step 3 opens, then Today shows and no call is made",
    async (_case, wanted, managed) => {
      hasBusiness(A);
      hasBusiness(B, {}, pictureTypes(), managed === 2 ? undefined : ["job.view_all"]);
      const page = await open(step3(wanted));

      await atPath(page, "/");
      await settle();

      expect(setupCalls()).toEqual([]);
      // Its own business does open.
      await act(async () => void (await page.router.navigate({ href: step3(A) })));
      await atStep3(page, NAMES.length);
    },
  );

  it("Given no `businessId` and one business with `business.manage`, when step 3 opens, then it uses that business", async () => {
    hasBusiness(A, {}, [], ["job.view_all"]);
    hasBusiness(B);
    const page = await open("/setup/job-types");
    await atStep3(page, NAMES.length);

    await pressContinue();

    await atInvite(page);
    expect(page.search()).toEqual({ businessId: B });
    expect(callsOf("listJobTypes").map((one) => one.query.businessId)).toEqual([B]);
  });

  it("Given the session ends on step 3, then no typed row is left for the next person", async () => {
    const page = await openStep3();
    await typePrice("Toilet repair", "from", "80");
    await addOwn("Gas line");
    await page.logOut();
    await atPath(page, "/log-in");
    world.members["user-2"] = { ...world.members["user-1"] };
    world.userId = "user-2";

    await page.logIn();
    await act(async () => void (await page.router.navigate({ href: step3(A) })));

    await atStep3(page, NAMES.length);
    expect(rowNames()).toEqual(NAMES);
    expect(prices("Toilet repair")).toEqual(["", ""]);
  });
});

describe("look and size", () => {
  it('Given a screen reader, then the preview is skipped, and the step, ticks and price fields have names ("Drain cleaning, from")', async () => {
    await openStep3();

    const drain = row("Drain cleaning");
    const names = [...drain.querySelectorAll('[role="checkbox"], input:not([type="checkbox"])')]
      .filter((one) => !one.closest('[aria-hidden="true"]'))
      .map(nameOf);

    expect(names).toEqual(["Drain cleaning", "Drain cleaning, from", "Drain cleaning, to"]);
    expect(words(preview())).toContain("New job");
    // Nothing in the picture can be reached by keyboard.
    expect(preview()?.querySelectorAll("a[href], button, input, [tabindex='0']")).toHaveLength(0);
    // The step is read, not only drawn as bars.
    const step = [...(main()?.querySelectorAll("*") ?? [])].find(
      (one) => words(one) === "Step 3 of 4",
    );
    expect(step).toBeDefined();
    expect(step?.closest('[aria-hidden="true"]')).toBeNull();
  });

  /** Words that are data: trades, their job types and what the test typed. */
  const data = new Set(
    Object.values(tradePacks).flatMap((pack) => [
      pack.name,
      ...pack.jobTypes.map((one) => one.name),
    ]),
  );
  const known = Object.values(en)
    .filter((entry): entry is string => typeof entry === "string")
    .filter((entry) => /[a-z]/i.test(entry.replace(/\{\w+\}/g, "")))
    .map(
      (entry) =>
        new RegExp(
          `^${entry
            .split(/\{\w+\}/)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join(".+")}$`,
        ),
    );
  /** Prices, clock times, phone numbers, a day and initials. */
  const isNumber = (word: string) =>
    /^[\d\s$,.:()+-]+$/.test(word) || /^\w{3}, \w{3} \d+$/.test(word) || /^[A-Z]{1,2}$/.test(word);

  function wordsOnPage(): string[] {
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      found.push(node.textContent?.trim() ?? "");
    }
    for (const name of ["placeholder", "aria-label", "title", "alt"]) {
      for (const one of document.body.querySelectorAll(`[${name}]`)) {
        found.push(one.getAttribute(name)?.trim() ?? "");
      }
    }
    return found.filter((word) => word !== "");
  }
  const leftovers = () =>
    wordsOnPage().filter(
      (word) => !data.has(word) && !isNumber(word) && !known.some((one) => one.test(word)),
    );
  const rawColors = () =>
    [...document.body.querySelectorAll("[style]")]
      .map((one) => (one.getAttribute("style") ?? "").replace(/var\([^)]*\)/g, ""))
      .filter((style) => /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i.test(style));

  it("Given the setup pages, then every word comes from `t()` and every color from a token", async () => {
    const page = await open("/");
    await until(() => expect(trades()).toHaveLength(7));
    await pressContinue();
    const step1 = [leftovers(), rawColors()];
    act(() => trades()[1]?.click());
    await pressContinue();
    await atStep2(page);
    await pressContinue();
    const step2 = [leftovers(), rawColors()];
    await fillBusiness("Drain cleaning");
    await pressContinue();
    await atStep3(page);
    await press(ADD);
    await typePrice("Leak repair", "from", "abc");
    await pressContinue();
    await until(() => expect(lines()).not.toBe(""));
    const last = [leftovers(), rawColors()];

    expect(step1).toEqual([[], []]);
    expect(step2).toEqual([[], []]);
    expect(last).toEqual([[], []]);
  });
});

describe("from step 2", () => {
  it("Given step 3 was left with typed rows and Continue saved them, when step 3 opens again, then the saved rows show", async () => {
    const page = await openStep3();
    await typePrice("Toilet repair", "from", "80");
    await pressContinue();
    await atInvite(page);
    typeNamed(A, "Toilet repair").priceMinCents = 9500;

    await act(async () => void (await page.router.navigate({ href: step3(A) })));

    await atStep3(page, NAMES.length);
    await until(() => expect(prices("Toilet repair")).toEqual(["95", ""]));
  });

  it("Given a new owner who picked Something else, when step 2 is saved, then step 3 opens with one empty row", async () => {
    const page = await openStep2("Something else");
    await fillBusiness();

    await pressContinue();

    await atStep3(page, 1);
    expect(rowNames()).toEqual([""]);
    expect(field("Job type name").value).toBe("");
  });
});
