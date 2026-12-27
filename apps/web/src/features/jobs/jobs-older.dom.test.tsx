// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4 (B345): Show older jobs, States and layout, and
// the business change. The whole page with its hooks in happy-dom; the API and the signed in person
// are fakes (test/jobs-page.fake.tsx, with the assumed markup). Now is 2:10 PM, Tuesday Dec 22
// 2026, Chicago. The 390, 900 and 1440 px line needs a real browser (tasks.md, 8).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  B,
  bands,
  button,
  CARLOS,
  DANI,
  dialog,
  doneJob,
  failed,
  filterBy,
  fortyJobs,
  host,
  job,
  lastAsk,
  manyJobs,
  never,
  OWNER,
  open,
  openFresh,
  openOnce,
  page,
  press,
  readAgain,
  renderAgain,
  rowOf,
  rows,
  search,
  settle,
  setUp,
  shown,
  tearDown,
  view,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const PLAIN = { businessId: A, limit: 25, withUnpaid: true };
/** The midnight that ends Dec 22 in Chicago. */
const TODAY_END = "2026-12-23T06:00:00.000Z";
const older = () => button("Show older jobs");
const cursorAsks = () => api.asked.filter((body) => "cursor" in body);

beforeAll(() => openOnce(<JobsPage />));
beforeEach(setUp);
afterEach(tearDown);

describe("web Jobs v4 Show older jobs", () => {
  it('Given `nextCursor`, when Show older jobs is pressed, then it asks once with that cursor, the rows join under the held ones, the open job stays open, and the note reads "40 of 40 jobs"', async () => {
    api.table = fortyJobs();
    await open(<JobsPage />);
    const before = shown().includes("25 of 40 jobs");
    await press(rowOf("Customer 3"));
    const title = words(dialog()?.querySelector("h2"));

    await press(older());

    expect(before).toBe(true);
    expect(cursorAsks()).toEqual([{ ...PLAIN, cursor: "c2" }]);
    expect(rows()).toHaveLength(40);
    expect(words(rows()[0])).toContain("Customer 1");
    expect(words(rows()[39])).toContain("Customer 40");
    expect(title).not.toBe("");
    expect(words(dialog()?.querySelector("h2"))).toBe(title);
    expect(shown()).toContain("40 of 40 jobs");
  });

  it.each([
    ["Last 7 days", "8 of 8 jobs from the last 7 days"],
    ["This week", "8 of 8 jobs from this week"],
    ["This month", "8 of 8 jobs from this month"],
    ["Last month", "8 of 8 jobs from last month"],
  ])('Given a date filter (%s), then the note reads "%s"', async (choice, note) => {
    api.table = () => page(manyJobs(8));
    await open(<JobsPage />);

    await filterBy(choice);

    expect(shown()).toContain(note);
  });

  /** Last 7 days of Dani with this many rows held, then Show older jobs. */
  const pressWith = async (held: number) => {
    const jobs = manyJobs(held);
    // Rows only in the answer Show older jobs counts: 80 rows drawn on every press are slow (B446).
    api.table = (body) => page(body.from && body.techIds ? jobs : []);
    await open(<JobsPage />);
    await filterBy("Last 7 days", "Dani");
    await press(older());
    return lastAsk();
  };

  it('Given Last 7 days with no `nextCursor`, when Show older jobs is pressed, then the date chip reads "Up to today", the other filters stay, and it asks page one from no start to the same end, with a `limit` of the rows held plus 25', async () => {
    const eight = await pressWith(8);

    const names = ["Last 7 days", "Up to today", "Dani"];
    const chips = names.map((name) => button(`Remove ${name}`) !== undefined);
    expect(eight).toEqual({ ...PLAIN, techIds: [DANI], to: TODAY_END, limit: 33 });
    expect(chips).toEqual([false, true, true]);
  });

  it("Given 80 rows held there, when Show older jobs is pressed, then the `limit` is 100 at most", async () => {
    const eighty = await pressWith(80);

    expect(eighty).toEqual({ ...PLAIN, techIds: [DANI], to: TODAY_END, limit: 100 });
  });

  it('Given 30 jobs in the days ahead, when Show older jobs is pressed past Last 7 days, then the held rows stay, the older ones follow, no job ahead shows, and the note reads "10 of 10 jobs up to today"', async () => {
    const ahead = manyJobs(30, 100).map((one) => ({ ...one, start: "2026-12-28T15:00:00.000Z" }));
    const held = manyJobs(8);
    const past = manyJobs(2, 9).map((one) => ({ ...one, start: "2026-12-01T15:00:00.000Z" }));
    // The API's order: today, the days ahead, then earlier days.
    api.table = ({ from, to, limit }) => {
      const found = [...held, ...ahead, ...past].filter(
        ({ start }) => (!from || start >= String(from)) && (!to || start < String(to)),
      );
      return page(found.slice(0, Number(limit)), { totals: { jobs: found.length } });
    };
    await open(<JobsPage />);
    await filterBy("Last 7 days");
    const before = rows().length;

    await press(older());

    const names = rows().map((row) => words(row).match(/Customer \d+/)?.[0]);
    expect(before).toBe(8);
    expect(names).toEqual(Array.from({ length: 10 }, (_, i) => `Customer ${i + 1}`));
    expect(shown()).toContain("10 of 10 jobs up to today");
    expect(older()).toBeUndefined();
  });

  it("Given a new date filter is loading, then the note keeps the words of the rows it is under", async () => {
    const jobs = manyJobs(8);
    api.table = () => page(jobs);
    await open(<JobsPage />);
    await filterBy("Last 7 days");
    let answer: (value: unknown) => void = () => undefined;
    api.table = () =>
      new Promise((resolve) => {
        answer = resolve;
      });

    await filterBy("This month");
    const loading = shown();
    answer(page(jobs));
    await settle();
    const loaded = shown();
    api.table = never;
    await press(button("Remove This month"));

    expect(loading).toContain("8 of 8 jobs from the last 7 days");
    expect(loaded).toContain("8 of 8 jobs from this month");
    expect(shown()).toContain("8 of 8 jobs from this month");
  });

  it("Given no `nextCursor` and no Last 7 days, then the button does not show", async () => {
    api.table = () => page(manyJobs(8));
    await open(<JobsPage />);

    const plain = older();
    const note = shown().includes("8 of 8 jobs");
    await filterBy("This month");

    expect(note).toBe(true);
    expect([plain, older()]).toEqual([undefined, undefined]);
  });

  it("Given older jobs are loading, or a new filter's first answer is, then a press does nothing", async () => {
    const forty = fortyJobs();
    api.table = (body) => (body.cursor ? never() : forty(body));
    await openFresh(<JobsPage />);
    await press(older());
    await press(older());
    const whileOlder = cursorAsks().length;

    api.table = (body) => (body.techIds ? never() : forty(body));
    await openFresh(<JobsPage />);
    api.asked.length = 0;
    await filterBy("Dani");
    // The button may be gone or off meanwhile; either way nothing older is asked.
    const button = older();
    if (button) await press(button);

    expect(whileOlder).toBe(1);
    expect(api.asked).toEqual([{ ...PLAIN, techIds: [DANI] }]);
  });

  /** The rows held before and after older jobs fail. */
  const failWith = async (code: string) => {
    const forty = fortyJobs();
    api.table = (body) => (body.cursor ? failed(code) : forty(body));
    await open(<JobsPage />);
    const first = rows().length;
    await press(older());
    return { forty, held: [first, rows().length] };
  };

  it("Given older jobs fail to load, then the held rows stay under a banner, and Try again asks for the same page", async () => {
    const { forty, held } = await failWith("internal");
    const text = shown();
    api.asked.length = 0;
    api.table = forty;
    await press(button("Try again"));
    const again = { asks: cursorAsks(), rows: rows().length };

    expect(held).toEqual([25, 25]);
    expect(text.indexOf("Couldn't refresh")).toBeGreaterThan(-1);
    expect(text.indexOf("Couldn't refresh")).toBeLessThan(text.indexOf("Customer 1"));
    expect(again).toEqual({ asks: [{ ...PLAIN, cursor: "c2" }], rows: 40 });
  });

  it.each(["permission_denied", "not_found"])(
    "Given older jobs answer 403 or 404, then no held job shows (%s)",
    async (code) => {
      const { held } = await failWith(code);

      expect(held).toEqual([25, 0]);
      expect(shown()).toContain("Jobs couldn't load");
    },
  );

  it("Given Last 7 days with no `nextCursor`, when the longer list fails to load, then the held rows stay under a banner, and Try again asks for the same page", async () => {
    const jobs = manyJobs(8);
    api.table = (body) => (body.limit === 33 ? failed("internal") : page(jobs));
    await open(<JobsPage />);
    await filterBy("Last 7 days");

    await press(older());
    const after = {
      rows: rows().length,
      banner: shown().includes("Couldn't refresh"),
      note: shown().includes("8 of 8 jobs from the last 7 days"),
    };
    api.asked.length = 0;
    api.table = () => page(manyJobs(33));
    await press(button("Try again"));

    expect(after).toEqual({ rows: 8, banner: true, note: true });
    expect(api.asked).toEqual([{ ...PLAIN, to: TODAY_END, limit: 33 }]);
    expect(rows()).toHaveLength(33);
  });

  it("Given a job on two pages (it changed between the reads), then it shows once", async () => {
    const [first, second] = manyJobs(2);
    if (!first || !second) throw new Error("No jobs");
    const parts = { totals: { jobs: 2 } };
    api.table = (body) =>
      body.cursor ? page([first, second], parts) : page([first], { ...parts, nextCursor: "c2" });
    await open(<JobsPage />);

    await press(older());

    expect(rows()).toHaveLength(2);
  });

  it("Given a filter, view or search change after older jobs were loaded, then it asks page one with no cursor and `limit` 25, and the drawer closes", async () => {
    const changes: [() => Promise<void>, object][] = [
      // The Filter jobs drawer closes itself, so any dialog left is the job's.
      [() => filterBy("Dani"), { techIds: [DANI] }],
      [() => press(view("In progress")), { statuses: ["on_the_way", "arrived"] }],
      [() => search("Belmont"), { q: "Belmont" }],
    ];
    // Two pages of one row each: the rows are drawn again on every press (B446).
    const parts = { totals: { jobs: 2 } };
    const first = page(manyJobs(1), { ...parts, nextCursor: "c2" });
    const second = page(manyJobs(1, 30), parts);
    api.table = (body) => (body.cursor === "c2" ? second : first);
    for (const [change, asked] of changes) {
      await openFresh(<JobsPage />);
      await press(older());
      await press(rowOf("Customer 30"));
      const opened = dialog() !== null;
      api.asked.length = 0;

      await change();

      expect(opened).toBe(true);
      expect(api.asked).toEqual([{ ...PLAIN, ...asked }]);
      expect(dialog()).toBeNull();
    }
  });
});

describe("web Jobs v4 states", () => {
  it("Given loading, error, offline, a failed reload, or a time zone not known or failed, then the page shows what it showed before, in the same words", async () => {
    api.table = never;
    await openFresh(<JobsPage />);
    const loading = shown();
    api.table = () => failed("internal");
    await openFresh(<JobsPage />);
    const error = shown();
    const reloadWith = async (code: string) => {
      api.table = () => page([job()]);
      await openFresh(<JobsPage />);
      api.table = () => failed(code);
      await readAgain();
      return { text: shown(), rows: rows().length };
    };
    const offline = await reloadWith("service_unavailable");
    const stale = await reloadWith("internal");
    api.asked.length = 0;
    api.answers.getCalendar = never;
    await openFresh(<JobsPage />);
    const noZone = shown();
    api.answers.getCalendar = () => failed("internal");
    await openFresh(<JobsPage />);

    expect(loading).toContain("Loading jobs list…");
    expect(error).toContain("Jobs couldn't load");
    expect(error).toContain("Your filters are still selected. Try loading this list again.");
    expect(offline).toEqual({ text: expect.stringContaining("You're offline"), rows: 1 });
    expect(stale).toEqual({ text: expect.stringContaining("Couldn't refresh"), rows: 1 });
    expect(noZone).toContain("Loading jobs list…");
    expect(shown()).toContain("Jobs couldn't load");
    expect(api.asked).toEqual([]);
  });

  it('Given no match, then "No jobs match these filters" shows under the column heads, with Clear filters when a filter, search text or drill is on; with Last 7 days, Show older jobs stays under it', async () => {
    api.table = () => page([], { allJobs: 128 });
    await open(<JobsPage />);
    const plain = { text: shown(), clear: button("Clear filters"), older: older() };

    await search("Belmont");
    const withSearch = button("Clear filters");
    await press(withSearch);
    await filterBy("Last 7 days");
    const withDate = { text: shown(), clear: button("Clear filters"), older: older() };
    await press(older());

    expect(plain.text).toContain("Showing 0 of 128 jobs");
    expect(plain.text).toContain("No jobs match these filters");
    expect(plain.clear).toBeUndefined();
    expect(plain.older).toBeUndefined();
    expect(withSearch).toBeDefined();
    expect(withDate.text).toContain("No jobs match these filters");
    expect(withDate.clear).toBeDefined();
    expect(withDate.older).toBeDefined();
    expect(host.querySelectorAll("thead th").length).toBeGreaterThan(4);
    expect(lastAsk()).toEqual({ ...PLAIN, to: TODAY_END });
  });
});

describe("web Jobs v4 business change", () => {
  const toB = async () => {
    auth.businesses = { [B]: OWNER };
    await renderAgain();
  };

  it("Given business A's jobs with older ones loaded, when the business changes to B, then no job, chip, count or cursor of A shows or is asked for B, and the drawer closes", async () => {
    const forty = fortyJobs();
    api.table = (body) => (body.businessId === A ? forty(body) : never());
    await open(<JobsPage />);
    await filterBy("Carlos Mendez");
    await press(older());
    await press(rowOf("Customer 30"));
    const before = { ask: lastAsk(), rows: rows().length, open: dialog() !== null };
    api.asked.length = 0;

    await toB();

    expect(before).toEqual({
      ask: { ...PLAIN, techIds: [CARLOS], cursor: "c2" },
      rows: 40,
      open: true,
    });
    expect(api.asked).toEqual([{ ...PLAIN, businessId: B }]);
    expect(rows()).toEqual([]);
    expect(bands()).toEqual([]);
    expect(button("Remove Carlos Mendez")).toBeUndefined();
    expect(shown()).not.toContain("Customer 1");
    expect(shown()).not.toContain("of 40 jobs");
    expect(dialog()).toBeNull();
  });

  it("Given a late answer for A's older jobs after the change to B, then it does not show", async () => {
    const forty = fortyJobs();
    let answer: (value: unknown) => void = () => undefined;
    const late = new Promise((resolve) => {
      answer = resolve;
    });
    api.table = (body) => {
      if (body.businessId === B) return page([doneJob({ customerName: "Only In B" })]);
      return body.cursor ? late : forty(body);
    };
    await open(<JobsPage />);
    await press(older());
    const asked = cursorAsks();
    await toB();

    answer(forty({ cursor: "c2" }));
    await settle();

    expect(asked).toEqual([{ ...PLAIN, cursor: "c2" }]);
    expect(rows().map((row) => words(row).includes("Only In B"))).toEqual([true]);
    expect(shown()).not.toContain("Customer 30");
  });
});
