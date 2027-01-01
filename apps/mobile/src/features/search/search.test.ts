// B153 acceptance, phone side: the Jobs tab list, the filter sheet, Save as and the states. The
// API decides the list, the totals and the saved sets; this builds the asks, the words and the
// states (plain TS, so the screen stays thin).
// Spec: agent-os/specs/2026-12-15-1025-search-extras
import {
  type ApiResult,
  type Calendar,
  type JobListItem,
  type JobSearchPage,
  type JobSearchRow,
  type SavedFilter,
  saveFilters,
  searchJobs,
} from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { jobRowRoute, jobsBusiness, type Me } from "../job-routes";
import { moneyText } from "../job-words";
import { noFilters } from "./jobs-tab";
import {
  dateBounds,
  filtersChip,
  jobsLine,
  jobsListState,
  jobsQuery,
  nextJobsCursor,
  noPicks,
  pickChips,
  pressSaveCurrent,
  pressShow,
  resetPicks,
  runStateAction,
  type SaveSet,
  type SearchContext,
  type SearchPicks,
  saveToggle,
  showButtonLabel,
  showCountQuery,
  stateCard,
  techCalendarQuery,
  techChoices,
} from "./search";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const SECOND_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000c";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";

// Wednesday 2026-11-18 in Chicago (standard time since Nov 1).
const ctx: SearchContext = {
  businessId: BUSINESS,
  timeZone: "America/Chicago",
  today: "2026-11-18",
};
const NOVEMBER = { from: "2026-11-01T05:00:00.000Z", to: "2026-12-01T06:00:00.000Z" };

const dani = { id: DANI, name: "Dani" };
/** The signed-in person, and the tech-job door's route (its door loads React Native). */
const me: Me = {
  userId: DANI,
  jobRoute: (businessId, jobId) => ({ pathname: "/job/[jobId]", params: { jobId, businessId } }),
};
const picks = (parts: Partial<SearchPicks> = {}): SearchPicks => ({ ...noPicks(), ...parts });
const daniCashNovember = picks({ tech: dani, payment: "cash", date: "this_month" });

const item = (parts: Partial<JobSearchRow> = {}): JobSearchRow => ({
  id: "0193b6a0-7c00-7000-8000-000000000101",
  businessId: BUSINESS,
  number: 1042,
  status: "done",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Maria Lopez",
  address: "2100 Ross Ave",
  techId: MIKE,
  techName: "Mike",
  start: "2026-12-10T18:00:00.000Z",
  closedAt: "2026-12-10T19:00:00.000Z",
  amountCents: 18000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  quotedPriceCents: null,
  notes: null,
  ...parts,
});

const page = (parts: Partial<JobSearchPage> = {}): JobSearchPage => ({
  items: [item()],
  nextCursor: null,
  totals: [
    { businessId: SECOND_BUSINESS, jobs: 5, amountCents: 50000, unpaidCents: 0 },
    { businessId: BUSINESS, jobs: 23, amountCents: 298000, unpaidCents: 0 },
  ],
  ...parts,
});

const savedSet = (filters: SavedFilter["filters"]): SavedFilter => ({
  id: "0193b6a0-7c00-7000-8000-000000000301",
  businessId: BUSINESS,
  name: "Dani, cash",
  filters,
  updatedAt: "2026-12-15T10:00:00.000Z",
});

const calendar: Calendar = {
  timeZone: "America/Chicago",
  from: "2026-11-18",
  days: 1,
  techs: [dani, { id: MIKE, name: "Mike" }],
  jobs: [],
};

describe("Jobs tab list", () => {
  it("given the Jobs tab, when it opens, then it asks `searchJobs` for the business with no filters, and shows “N jobs” and “$X total” from that business's totals", () => {
    const business = jobsBusiness({
      [SECOND_BUSINESS]: ["job.accept"],
      [BUSINESS]: ["job.accept"],
    });

    const body = jobsQuery({ ...ctx, businessId: business as string }, noPicks(), "");
    const line = jobsLine(page().totals, BUSINESS);

    expect(business).toBe(BUSINESS);
    expect(body).toEqual({ businessId: BUSINESS });
    expect(line).toEqual({ jobs: "23 jobs", total: "$2,980 total" });
  });

  it("Given a person who works for one business and runs another, then Jobs shows the one they run, whichever id is first", () => {
    const runsSecond = { [BUSINESS]: ["job.accept"], [SECOND_BUSINESS]: ["job.view_all"] } as const;
    const runsFirst = { [BUSINESS]: ["job.view_all"], [SECOND_BUSINESS]: ["job.accept"] } as const;

    expect([jobsBusiness(runsSecond), jobsBusiness(runsFirst), jobsBusiness({})]).toEqual([
      SECOND_BUSINESS,
      BUSINESS,
      null,
    ]);
  });

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
  it("R24. Given a tech's own list with a taxed job, when its totals show, then they have the tax, as its rows do", () => {
    const line = page().totals.find((one) => one.businessId === BUSINESS);
    if (!line) throw new Error("no totals");

    const shown = jobsLine([{ ...line, taxCents: 825 }], BUSINESS);

    expect(shown.total).toBe("$2,988.25 total");
  });

  it("given totals or a job's money with cents, when they show, then the cents show too and nothing is rounded", () => {
    const whole = moneyText(18000);
    const cents = moneyText(12950);

    expect(whole).toBe("$180");
    expect(cents).toBe("$129.50");
  });

  it("given a page with `nextCursor`, when the list is scrolled to the end, then the next page is asked with that cursor", () => {
    const first = page({ nextCursor: "abc" });

    const cursor = nextJobsCursor(first);
    const body = jobsQuery(ctx, noPicks(), "", cursor);

    expect(cursor).toBe("abc");
    expect(body).toEqual({ businessId: BUSINESS, cursor: "abc" });
    expect(nextJobsCursor(page({ nextCursor: null }))).toBeUndefined();
  });
});

describe("filter sheet", () => {
  it("given an owner, when the sheet opens, then the Technician group lists the tech names from the calendar of today", () => {
    const owner = ["job.view_all", "job.assign"] as const;

    const ask = techCalendarQuery(ctx, [...owner]);
    const choices = techChoices([...owner], calendar);

    expect(ask).toEqual({ businessId: BUSINESS, from: "2026-11-18", days: 1 });
    expect(choices).toEqual([dani, { id: MIKE, name: "Mike" }]);
  });

  it("given a tech, when the sheet opens, then there is no Technician group", () => {
    const tech = ["job.accept", "job.update_status", "job.close"] as const;

    const ask = techCalendarQuery(ctx, [...tech]);
    const choices = techChoices([...tech], undefined);

    expect(ask).toBeNull();
    expect(choices).toBeNull();
  });

  it("given picks Dani, Cash and this month, when Show is pressed, then the list asks with `techIds` [Dani], `paymentMethods` [cash], and `from`/`to` of this month in the business time zone", () => {
    const picked = daniCashNovember;

    const body = jobsQuery(ctx, picked, "");

    expect(body).toEqual({
      businessId: BUSINESS,
      techIds: [DANI],
      paymentMethods: ["cash"],
      ...NOVEMBER,
    });
  });

  it("given “This week” or “Last month”, when picked, then `from`/`to` are that week (Monday start) or that month in the business time zone", () => {
    const today = ctx.today;

    const week = dateBounds("this_week", today, ctx.timeZone);
    const lastMonth = dateBounds("last_month", today, ctx.timeZone);

    // Monday 2026-11-16 to Monday 2026-11-23, midnight in Chicago (UTC-6).
    expect(week).toEqual({ from: "2026-11-16T06:00:00.000Z", to: "2026-11-23T06:00:00.000Z" });
    // October 2026 starts in daylight time (UTC-5) and ends in daylight time too.
    expect(lastMonth).toEqual({ from: "2026-10-01T05:00:00.000Z", to: "2026-11-01T05:00:00.000Z" });
    expect(jobsQuery(ctx, picks({ date: "this_week" }), "")).toMatchObject(week);
  });

  it("given picks, when the sheet shows, then the button reads “Show N jobs” from a `limit: 1` search with those picks", () => {
    const picked = daniCashNovember;

    const body = showCountQuery(ctx, picked, "");
    const label = showButtonLabel(page().totals, BUSINESS);

    expect(body).toEqual({
      businessId: BUSINESS,
      techIds: [DANI],
      paymentMethods: ["cash"],
      ...NOVEMBER,
      limit: 1,
    });
    expect(label).toBe("Show 23 jobs");
  });

  it("given three groups picked, when the list shows, then the chip reads “Filters, 3” and one chip per pick follows (“November”, “Dani”, “Cash”)", () => {
    const picked = daniCashNovember;

    const chip = filtersChip(picked);
    const chips = pickChips(picked, ctx);

    expect(chip).toBe("Filters, 3");
    expect(chips).toEqual(["November", "Dani", "Cash"]);
  });

  it("given picks, when Reset is pressed, then every group is cleared", () => {
    const picked = picks({ tech: dani, payment: "cash", date: "this_month", status: "done" });

    const reset = resetPicks();

    expect(filtersChip(picked)).toBe("Filters, 4");
    expect(reset).toEqual({ date: null, status: null, tech: null, payment: null });
    expect(filtersChip(reset)).toBe("Filters");
  });
});

describe("Save as", () => {
  it('given picks Dani and Cash, when the sheet shows, then the toggle reads `Save as "Dani, cash"`', () => {
    const picked = picks({ tech: dani, payment: "cash" });

    const toggle = saveToggle(picked, []);

    expect(toggle).toEqual({ label: 'Save as "Dani, cash"', on: false, saved: false });
  });

  it("given no pick, when the sheet shows, then there is no save toggle", () => {
    const picked = noPicks();

    const toggle = saveToggle(picked, []);

    expect(toggle).toBeNull();
  });

  it("given the toggle on, when Show is pressed, then `saveFilters` is sent with that name and the picks (date as `this_month`, not fixed dates), and the filters apply", async () => {
    const save = vi.fn(
      async (): Promise<ApiResult<{ savedFilter: SavedFilter }>> => ({
        ok: true,
        value: { savedFilter: savedSet({}) },
      }),
    );
    const apply = vi.fn();

    const shown = await pressShow({
      ctx,
      picks: daniCashNovember,
      saveOn: true,
      savedSets: [],
      save,
      apply,
    });

    const sent = save.mock.calls[0] as unknown as [{ name: string }] | undefined;
    expect(save).toHaveBeenCalledWith({
      businessId: BUSINESS,
      name: expect.any(String),
      filters: { techIds: [DANI], paymentMethods: ["cash"], date: "this_month" },
    });
    expect(saveToggle(daniCashNovember, [])?.label).toBe(`Save as "${sent?.[0].name}"`);
    expect(apply).toHaveBeenCalledWith(daniCashNovember);
    expect(shown.message).toBeNull();
  });

  it("given picks equal to a saved set, when the sheet shows, then the toggle is on and Show sends no save", async () => {
    const picked = picks({ tech: dani, payment: "cash" });
    const sets = [savedSet({ paymentMethods: ["cash"], techIds: [DANI] })];
    const save = vi.fn();
    const apply = vi.fn();

    const toggle = saveToggle(picked, sets);
    await pressShow({ ctx, picks: picked, saveOn: true, savedSets: sets, save, apply });

    expect(toggle).toEqual({ label: 'Save as "Dani, cash"', on: true, saved: true });
    expect(save).not.toHaveBeenCalled();
    expect(apply).toHaveBeenCalledWith(picked);
  });

  it("given a save answered 422, when Show is pressed, then the sheet says “You keep 20 saved filters already” and the filters still apply", async () => {
    const save = vi.fn(
      async (): Promise<ApiResult<{ savedFilter: SavedFilter }>> => ({
        ok: false,
        status: 422,
        error: { code: "too_many_saved_filters", message: "Too many" },
      }),
    );
    const apply = vi.fn();
    const picked = picks({ tech: dani, payment: "cash" });

    const shown = await pressShow({ ctx, picks: picked, saveOn: true, savedSets: [], save, apply });

    expect(shown.message).toBe("You keep 20 saved filters already");
    expect(apply).toHaveBeenCalledWith(picked);
  });
});

// Spec: agent-os/specs/2026-12-25-2001-close-photo-tech-and-long-filter (B649).
describe("Save as with a long tech name", () => {
  const LONG = "Maximilian".repeat(8);
  const named = (name: string, parts: Partial<SearchPicks> = {}) =>
    picks({ tech: { id: DANI, name }, ...parts });
  /** The API: refuses what the contract refuses, keeps the rest. */
  const savedApi = () => {
    const names: string[] = [];
    const sets: SavedFilter[] = [];
    const save: SaveSet = async (body) => {
      names.push(body.name);
      if (!saveFilters.body.safeParse(body).success) {
        return { ok: false, status: 400, error: { code: "validation_failed", message: "Bad" } };
      }
      const savedFilter = { ...savedSet(body.filters), name: body.name };
      sets.push(savedFilter);
      return { ok: true, value: { savedFilter } };
    };
    return { names, sets, save };
  };
  /** Saves from the filter sheet: the name sent and what the sheet says. */
  const saveFromSheet = async (picked: SearchPicks) => {
    const { names, sets, save } = savedApi();
    const input = { ctx, picks: picked, saveOn: true, savedSets: [], save, apply: vi.fn() };
    const { message } = await pressShow(input);
    return { name: names[0] ?? "", sets, message };
  };

  it("given a tech with a name of 80 characters and one pick of every other group, when the filters are saved, then the name sent has at most 60 characters, the contract accepts it, and it ends with the other picks in full", async () => {
    const picked = named(LONG, { payment: "card", date: "this_month", status: "canceled" });

    const { name, message } = await saveFromSheet(picked);

    expect(name.length).toBeLessThanOrEqual(60);
    expect(message).toBeNull();
    expect(name).toMatch(/^Maximilian\w+…, card, this month, canceled$/);
  });

  it("given the same tech and no other pick, when the filters are saved, then the name is the start of the tech's name and “…”, 60 characters at most", async () => {
    const { name } = await saveFromSheet(named(LONG));

    expect(name.length).toBeLessThanOrEqual(60);
    expect(name).toMatch(/^Maximilian\w+…$/);
    expect(LONG.startsWith(name.slice(0, -1))).toBe(true);
  });

  it("given a name of exactly 60 characters, when it is saved, then it is not cut; given 61, then it is", async () => {
    const fits = await saveFromSheet(named("a".repeat(54), { payment: "cash" }));
    const over = await saveFromSheet(named("a".repeat(55), { payment: "cash" }));

    expect(fits.name).toBe(`${"a".repeat(54)}, cash`);
    expect(over.name).toMatch(/^a+…, cash$/);
    expect(over.name.length).toBeLessThanOrEqual(60);
  });

  it.each([
    ["an emoji", "😀"],
    ["a space", " "],
    ["a space and an emoji", " 😀"],
  ])(
    "given a long name with %s where it is cut, when it is saved, then no half emoji is sent and no space stands before the “…”",
    async (_what, odd) => {
      // Every place near the cut, so the test does not depend on where exactly it falls.
      for (let before = 54; before <= 60; before += 1) {
        const { name } = await saveFromSheet(named(`${"a".repeat(before)}${odd}${"b".repeat(15)}`));

        expect(name, `${before}`).toMatch(/\S…$/);
        expect(name, `${before}`).not.toMatch(/\p{Surrogate}/u);
        expect(name.length, `${before}`).toBeLessThanOrEqual(60);
      }
    },
  );

  it("given a long name, when the toggle shows, then its label has the same name that is sent, from the filter sheet and from Saved sets", async () => {
    const picked = named(LONG, { payment: "cash" });
    const { names, save } = savedApi();

    const label = saveToggle(picked, [])?.label;
    const fromSheet = await saveFromSheet(picked);
    const fromSets = await pressSaveCurrent({ ctx, picks: picked, save });

    expect(label).toMatch(/^Save as "Maximilian\w+…, cash"$/);
    expect(label).toBe(`Save as "${fromSheet.name}"`);
    expect(label).toBe(`Save as "${names[0]}"`);
    expect(fromSets.message).toBeNull();
  });

  it("given a set saved with a cut name, when the same picks are made again, then the toggle reads as saved", async () => {
    const { name, sets } = await saveFromSheet(named(LONG, { payment: "cash" }));

    const toggle = saveToggle(named(LONG, { payment: "cash" }), sets);

    expect(toggle).toEqual({ label: `Save as "${name}"`, on: true, saved: true });
  });

  it("given the longest name the phone allows, when `saveFilters` is parsed, then it passes, and one more character fails", async () => {
    const { name } = await saveFromSheet(named(LONG));
    const parses = (sent: string) =>
      saveFilters.body.safeParse({
        businessId: BUSINESS,
        name: sent,
        filters: { techIds: [DANI] },
      }).success;

    expect(parses(name)).toBe(true);
    expect(parses(`${name}x`)).toBe(false);
  });
});

describe("states", () => {
  const none = { isPending: false, data: undefined, offline: false };

  it("given the list loading, when it shows, then “Loading filtered jobs…” shows", () => {
    const state = jobsListState({ ...none, isPending: true });

    const card = stateCard(state);

    expect(state).toBe("loading");
    expect(card).toEqual({ title: "Loading filtered jobs…", action: null });
  });

  it("given no job matches, when the list shows, then “No jobs match” and Clear filters show; Clear filters clears picks and search", () => {
    const state = jobsListState({ ...none, data: page({ items: [], totals: [] }) });

    const card = stateCard(state);
    const cleared = noFilters();

    expect(state).toBe("empty");
    expect(card).toEqual({
      title: "No jobs match",
      action: { kind: "clear", label: "Clear filters" },
    });
    expect(cleared).toEqual({ quick: null, picks: noPicks(), q: "" });
    const clear = vi.fn();
    runStateAction(card.action, { refetch: vi.fn(), clear });
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("given the search fails, when it shows, then “The jobs didn't load” and Try again show; Try again asks again", () => {
    const state = jobsListState(none);

    const card = stateCard(state);

    expect(state).toBe("failed");
    expect(card).toEqual({
      title: "The jobs didn't load",
      action: { kind: "retry", label: "Try again" },
    });
    const refetch = vi.fn();
    const clear = vi.fn();
    runStateAction(card.action, { refetch, clear });
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(clear).not.toHaveBeenCalled();
  });

  it("given no connection, when it shows, then “No internet” and Try again show, with the unplugged picture (B541)", () => {
    const state = jobsListState({ ...none, offline: true });

    const card = stateCard(state);

    expect(state).toBe("offline");
    expect(card).toEqual({
      title: "No internet",
      action: { kind: "retry", label: "Try again" },
      pose: "unplugged",
    });
    const refetch = vi.fn();
    runStateAction(card.action, { refetch, clear: vi.fn() });
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187): a tap on an open job in the
// owner's Jobs list opens Owner job; canceled rows stay as they are (done rows open Past job, B316).
describe("Jobs list row tap (B187)", () => {
  const owner = ["job.view_all", "team.manage", "customer.view"];

  it.each(["new", "offered", "accepted", "on_the_way", "arrived"] as const)(
    "Given the owner's Jobs list, when they tap an open job (%s), then the Owner job screen opens for that job",
    (status) => {
      const row = item({ status, closedAt: null, amountCents: null, paymentMethod: null });

      const route = jobRowRoute(row, owner, BUSINESS, me);

      expect(route).toEqual({
        pathname: "/owner-job/[jobId]",
        params: { jobId: row.id, businessId: BUSINESS },
      });
    },
  );

  it("Given the owner's Jobs list, when they tap a canceled job, then it opens, for who canceled it and why", () => {
    const row = item({ status: "canceled" });

    const route = jobRowRoute(row, owner, BUSINESS, me);

    expect(route).toMatchObject({
      pathname: "/past-job/[jobId]",
      params: { jobId: row.id },
    });
  });
});

// Spec: agent-os/specs/2026-12-21-1030-past-job-full (B316), "Phone: Jobs list opens Past job".
// Assumed door: jobRowRoute(item, actions, businessId) in search.ts answers the route a row tap
// opens (Past job from the past-job door, Owner job from the owner-job door) or null.
describe("Jobs list row route (B316)", () => {
  const owner = ["job.view_all", "team.manage", "customer.view"];
  const tech = ["job.accept", "job.update_status", "job.close"];
  const office = ["job.view_all"];
  const JOB = "0193b6a0-7c00-7000-8000-000000000101";
  const pastJob = { pathname: "/past-job/[jobId]", params: { jobId: JOB, businessId: BUSINESS } };

  it("Given the owner's Jobs list, when they tap a done job, then Past job opens for that job and business", () => {
    const row = item({ id: JOB, status: "done" });

    const route = jobRowRoute(row, owner, BUSINESS, me);

    expect(route).toEqual(pastJob);
  });

  it("Given the owner's Jobs list, when they tap an open job, then Owner job opens, as before", () => {
    const row = item({
      id: JOB,
      status: "arrived",
      closedAt: null,
      amountCents: null,
      paymentMethod: null,
    });

    const route = jobRowRoute(row, owner, BUSINESS, me);

    expect(route).toEqual({
      pathname: "/owner-job/[jobId]",
      params: { jobId: JOB, businessId: BUSINESS },
    });
  });

  it("Given the owner's Jobs list, when they tap a canceled job, then it opens, for who canceled it and why", () => {
    const row = item({ id: JOB, status: "canceled" });

    const route = jobRowRoute(row, owner, BUSINESS, me);

    expect(route).toMatchObject({
      pathname: "/past-job/[jobId]",
      params: { jobId: row.id },
    });
  });

  it("Given a tech's Jobs list, when they tap their done job, then nothing opens", () => {
    const row = item({ id: JOB, status: "done", techId: DANI, techName: "Dani" });

    const route = jobRowRoute(row, tech, BUSINESS, me);

    expect(route).toBeNull();
  });

  it("Given a member with `job.view_all` but not `team.manage`, when they tap a done job, then Past job opens", () => {
    const row = item({ id: JOB, status: "done" });

    const route = jobRowRoute(row, office, BUSINESS, me);

    expect(route).toEqual(pastJob);
  });
});

// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4 (B506): the calendar opens a job by the same rule.
describe("A card of the calendar (B506)", () => {
  it("Given a card, when pressed, then the job opens as it does from Jobs, from only what a calendar job has", () => {
    const owner = ["job.view_all", "team.manage"];
    const { id } = item();
    const opens = (status: JobListItem["status"]) =>
      jobRowRoute({ id, status, techId: DANI }, owner, BUSINESS, me);

    expect(opens("done")).toMatchObject({ pathname: "/past-job/[jobId]", params: { jobId: id } });
    expect(opens("on_the_way")).toMatchObject({
      pathname: "/owner-job/[jobId]",
      params: { jobId: id },
    });
    expect(opens("canceled")).toMatchObject({ pathname: "/past-job/[jobId]" });
  });
});

// Spec: agent-os/specs/2026-12-22-2309-tech-opens-own-job (B368).
describe("A tech opens their own job from Jobs (B368)", () => {
  const owner = ["job.view_all", "team.manage", "job.update_status"];
  const tech = ["job.accept", "job.update_status", "job.close"];
  const office = ["job.view_all", "job.update_status"];
  const row = (status: JobListItem["status"], techId: string | null = DANI) =>
    item({ status, techId, closedAt: null, amountCents: null, paymentMethod: null });
  const params = { jobId: item().id, businessId: BUSINESS };
  const jobPage = { pathname: "/job/[jobId]", params };

  it.each(["accepted", "on_the_way", "arrived"] as const)(
    "Given a tech's own %s job in Jobs, when tapped, then the job page opens",
    (status) => {
      expect(jobRowRoute(row(status), tech, BUSINESS, me)).toEqual(jobPage);
    },
  );

  it.each(["done", "canceled"] as const)(
    "Given a %s row, then a tech's tap still opens nothing",
    (status) => {
      expect(jobRowRoute(row(status), tech, BUSINESS, me)).toBeNull();
    },
  );

  it.each(["new", "offered"] as const)(
    "Given a %s row, when a tech taps it, then it does not open as a job",
    (status) => {
      expect(jobRowRoute(row(status), tech, BUSINESS, me)).toBeNull();
    },
  );

  it("Given a job that is now another tech's, when the tech taps its row, then nothing opens", () => {
    expect(jobRowRoute(row("accepted", MIKE), tech, BUSINESS, me)).toBeNull();
    expect(jobRowRoute(row("accepted", null), tech, BUSINESS, me)).toBeNull();
  });

  it("Given a tech without `job.update_status`, when they tap their own open job, then nothing opens", () => {
    expect(jobRowRoute(row("accepted"), ["job.accept"], BUSINESS, me)).toBeNull();
  });

  it("Given a person who is owner in one business and tech in another, when they tap their own open job, then Owner job opens in the first and the job page in the second", () => {
    const second = { ...row("arrived"), businessId: SECOND_BUSINESS };

    expect(jobRowRoute(row("arrived"), owner, BUSINESS, me)).toEqual({
      pathname: "/owner-job/[jobId]",
      params,
    });
    expect(jobRowRoute(second, tech, SECOND_BUSINESS, me)).toEqual({
      pathname: "/job/[jobId]",
      params: { jobId: second.id, businessId: SECOND_BUSINESS },
    });
  });

  it("Given a member with `job.view_all` but not `team.manage`, when they tap an open job, then only their own opens the job page", () => {
    expect(jobRowRoute(row("accepted"), office, BUSINESS, me)).toEqual(jobPage);
    expect(jobRowRoute(row("accepted", MIKE), office, BUSINESS, me)).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("the text of a search", () => {
  it("Given a search text with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", () => {
    const typed = ["Maria\tLopez", "Maria \ud83d"];

    const asks = typed.flatMap((q) => [
      jobsQuery(ctx, noPicks(), q),
      showCountQuery(ctx, noPicks(), q),
    ]);

    expect(asks.map((ask) => ask.q)).toEqual(["Maria Lopez", "Maria Lopez", "Maria", "Maria"]);
    for (const ask of asks) expect(searchJobs.body.safeParse(ask).success).toBe(true);
  });

  it("Given a search with fewer than 2 characters left, when it is typed, then it asks without `q`", () => {
    const typed = ["\u0000\u0007\u009f", "M\u0000"];

    const asks = typed.map((q) => jobsQuery(ctx, noPicks(), q));

    for (const ask of asks) expect(ask).not.toHaveProperty("q");
  });
});
