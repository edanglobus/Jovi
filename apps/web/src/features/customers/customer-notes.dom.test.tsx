// Spec: agent-os/specs/2026-12-26-0130-customer-panel-notes (B650). The whole page in the shell; the API
// is a fake (test/people-api.fake.ts). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago. After a refusal
// the page is on the app's query client, every draw looked at (test/after-refusal.fake.tsx).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askAgain,
  askInto500,
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import {
  A,
  api,
  auth,
  B,
  inDialog,
  readAgain,
  section,
  sentTo,
  words,
} from "../../../test/jobs-page.fake";
import {
  back,
  EVERY,
  jobRows,
  manySarahJobs,
  numbered,
  openPage,
  panelText,
  press,
  pressJob,
  pressRow,
  SARAH,
  sarahJob,
  setUp,
  tearDown,
  title,
  url,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(() => {
  setUp();
  startAppClient();
});
afterEach(tearDown);

const GATE = "Gate code 4471, ring twice";
const DOG = "Dog in the back yard";

/** A done job of Sarah on Dec 17, by Dani. */
const noted = (number: number, notes: string | null) => ({
  ...sarahJob({ number, start: "2026-12-17T16:00:00.000Z" }),
  notes,
});
const bare = (number: number) => `${numbered(number)} · Dec 17 · Dani Reyes`;

async function openSarah() {
  await openPage("/customers");
  await pressRow("Sarah Miller");
}
async function openSarahOnAppClient() {
  await openPage("/customers", (page) => <OnAppClient>{page}</OnAppClient>);
  await pressRow("Sarah Miller");
}

const rowOf = (number: number) =>
  [...(section("Jobs")?.querySelectorAll("li") ?? [])].find((one) =>
    words(one).includes(numbered(number)),
  );
/** The element under the job's title, its line breaks kept. */
const lineOf = (number: number) =>
  [...(rowOf(number)?.querySelectorAll("span") ?? [])]
    .filter((one) => one.textContent?.startsWith(`${numbered(number)} ·`))
    .at(-1);
const textOf = (number: number) => lineOf(number)?.textContent;
/** happy-dom lays nothing out: a line break shows only in a box that keeps it. */
const keepsBreaks = (number: number) =>
  lineOf(number)?.closest(".whitespace-pre-line, .whitespace-pre-wrap") != null;

describe("job notes in the customer panel: the row", () => {
  it('Given a job with notes, when the customer\'s panel opens, then the notes stand on their own line under "1042 · Dec 17 · Dani" with its number sign, and the amount and status stay as before', async () => {
    world.jobs = [noted(1042, GATE)];

    await openSarah();

    expect(textOf(1042)).toBe(`${bare(1042)}\n${GATE}`);
    expect(keepsBreaks(1042)).toBe(true);
    expect(words(rowOf(1042))).toContain("$185.00");
    expect(words(rowOf(1042))).toContain("Done");
  });

  it("Given a job with no notes (null), then its row is as before, with no empty line", async () => {
    world.jobs = [noted(1042, null)];

    await openSarah();

    expect(textOf(1042)).toBe(bare(1042));
    expect(jobRows("Jobs")).toHaveLength(1);
  });

  it("Given three jobs where two have notes, then each note stands in its own job's row, and the third has none", async () => {
    world.jobs = [noted(1042, GATE), noted(1043, DOG), noted(1044, null)];

    await openSarah();

    expect([textOf(1042), textOf(1043), textOf(1044)]).toEqual([
      `${bare(1042)}\n${GATE}`,
      `${bare(1043)}\n${DOG}`,
      bare(1044),
    ]);
  });

  it("Given notes of two lines, then they show as two lines", async () => {
    world.jobs = [noted(1042, `${GATE}\n${DOG}`)];

    await openSarah();

    expect(textOf(1042)?.split("\n")).toEqual([bare(1042), GATE, DOG]);
    expect(keepsBreaks(1042)).toBe(true);
  });

  it("Given notes of 1,000 characters, one word of them 200 long, then all of it shows, in a row that breaks long words", async () => {
    const notes = `${"k".repeat(200)} ${"spare key under the mat ".repeat(40)}`
      .slice(0, 999)
      .padEnd(1_000, ".");
    world.jobs = [noted(1042, notes)];

    await openSarah();

    expect(notes).toHaveLength(1_000);
    expect(textOf(1042)).toBe(`${bare(1042)}\n${notes}`);
    expect(lineOf(1042)?.closest(".wrap-anywhere, .wrap-break-word")).not.toBeNull();
    expect(lineOf(1042)?.closest(".truncate, [class*='line-clamp']")).toBeNull();
  });

  it("Given notes that look like HTML, then they show as plain text", async () => {
    const notes = '<b>side door</b><img src="x" onerror="alert(1)">';
    world.jobs = [noted(1042, notes)];

    await openSarah();

    expect(textOf(1042)).toBe(`${bare(1042)}\n${notes}`);
    expect(rowOf(1042)?.querySelector("b, img")).toBeNull();
  });

  it('Given "Show more jobs", then the notes of the next page show too, and those of the first page stay', async () => {
    world.jobs = manySarahJobs(30).map((row, at) => ({
      ...row,
      notes: at === 0 ? GATE : at === 27 ? DOG : null,
    }));
    await openSarah();
    const first = panelText();

    await press(inDialog("Show more jobs"));

    expect(first).toContain(GATE);
    expect(first).not.toContain(DOG);
    expect(jobRows("Jobs")).toHaveLength(30);
    expect(textOf(1100)).toContain(`\n${GATE}`);
    expect(textOf(1073)).toContain(`\n${DOG}`);
  });

  it("Given a job with notes, when its row is pressed, then the job opens as before", async () => {
    world.jobs = [noted(1042, GATE)];
    await openSarah();
    const before = textOf(1042);

    await pressJob("Jobs", numbered(1042));

    expect(before).toContain(GATE);
    expect(sentTo("getJobDetail").at(-1)?.input.params).toMatchObject({ jobId: world.jobs[0]?.id });
    expect(back("Sarah Miller")).toBeDefined();
    expect(panelText()).toContain(`Job ${numbered(1042)}Done`);
  });
});

describe("job notes in the customer panel: permissions", () => {
  it.each(["job.view_all", "customer.view"])(
    "Given an owner of A who has only `%s` in B, then the jobs are asked only for A, with `businessId` and `customerId` in the body, and no note is in the page's URL",
    async (action) => {
      auth.businesses = { [A]: EVERY, [B]: [action] };
      world.jobs = [noted(1042, GATE), { ...noted(2001, DOG), businessId: B }];

      await openSarah();

      expect(panelText()).toContain(GATE);
      expect(panelText()).not.toContain(DOG);
      expect(sentTo("searchJobs").length).toBeGreaterThan(0);
      for (const { input } of sentTo("searchJobs")) {
        expect(input.body).toMatchObject({ businessId: A, customerId: SARAH });
        expect(input.query).toBeUndefined();
      }
      for (const at of [url(), window.location.href]) {
        expect(decodeURIComponent(at)).not.toMatch(/gate|4471|ring/i);
      }
    },
  );

  it("Given the API answers `notes` null on every row (the caller lost `customer.view`), when the jobs are read again, then no note stays", async () => {
    world.jobs = [noted(1042, GATE), noted(1043, DOG)];
    await openSarah();
    const before = panelText();
    world.jobs = world.jobs.map((row) => ({ ...row, notes: null }));

    await readAgain();

    expect(before).toContain(GATE);
    expect(before).toContain(DOG);
    expect(panelText()).not.toContain(GATE);
    expect(panelText()).not.toContain(DOG);
    expect(textOf(1042)).toBe(bare(1042));
  });
});

const set = (route: string) => (answer: () => unknown) => {
  api.answers[route] = answer;
};

describe("job notes in the customer panel: after a refusal", () => {
  it.each(REFUSALS)(
    "Given notes on screen, when the jobs are refused (%s) and the next read gets a 500, then no draw since the refusal shows a note",
    async (code) => {
      world.jobs = [noted(1042, GATE)];
      await openSarahOnAppClient();
      const held = panelText();

      await refuse(set("searchJobs"), code);
      await askInto500(set("searchJobs"));

      expect(held).toContain(GATE);
      expect(seenSince([GATE])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    'Given notes on the first page, when "Show more jobs" is refused (%s) and the next read gets a 500, then no job and no note of the first page shows either',
    async (code) => {
      world.jobs = manySarahJobs(30).map((row, at) => ({ ...row, notes: at === 0 ? GATE : null }));
      await openSarahOnAppClient();
      const held = panelText();

      await refuse(set("searchJobs"), code, () => press(inDialog("Show more jobs")));
      await askInto500(set("searchJobs"));

      expect(held).toContain(GATE);
      expect(seenSince([GATE, numbered(1100)])).toEqual([]);
      expect(jobRows("Jobs")).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given notes on screen, when only the customer's own read is refused (%s) and the next one gets a 500, then no draw since shows a note; the job rows may stay",
    async (code) => {
      world.jobs = [noted(1042, GATE)];
      await openSarahOnAppClient();
      const held = panelText();

      await refuse(set("getCustomer"), code);
      await askInto500(set("getCustomer"));

      expect(held).toContain(GATE);
      expect(title()).toBe("Sarah Miller");
      expect(seenSince([GATE])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given that read answers again, then the notes show again (%s)",
    async (code) => {
      world.jobs = [noted(1042, GATE)];
      await openSarahOnAppClient();
      const usual = api.answers.getCustomer;
      await refuse(set("getCustomer"), code);
      const hidden = panelText();
      Object.assign(api.answers, { getCustomer: usual });

      await askAgain();

      expect(hidden).not.toContain(GATE);
      expect(textOf(1042)).toBe(`${bare(1042)}\n${GATE}`);
    },
  );

  it.each(REFUSALS)(
    "Given a job open from the panel, when the customer's own read is refused (%s), then the job stays open, and going back shows the job's row with no note",
    async (code) => {
      world.jobs = [noted(1042, GATE)];
      await openSarahOnAppClient();
      const held = panelText();
      await pressJob("Jobs", numbered(1042));

      await refuse(set("getCustomer"), code);
      const open = panelText();
      await press(back("Sarah Miller"));

      expect(held).toContain(GATE);
      expect(open).toContain(`Job ${numbered(1042)}Done`);
      expect(textOf(1042)).toBe(bare(1042));
      expect(seenSince([GATE])).toEqual([]);
    },
  );

  it('Given notes on screen, when the jobs get a 500 with no refusal, then the rows stay with their notes, "Couldn\'t refresh" and Try again', async () => {
    world.jobs = [noted(1042, GATE)];
    await openSarahOnAppClient();

    await askInto500(set("searchJobs"));

    expect(textOf(1042)).toBe(`${bare(1042)}\n${GATE}`);
    expect(words(section("Jobs"))).toContain("Couldn't refresh");
    expect(inDialog("Try again")).toBeDefined();
  });
});
