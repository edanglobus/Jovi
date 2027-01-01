// B199 acceptance, phone side: Saved sets, opened from the filter sheet (B505), and its sheet (list, pick,
// Save current filters). The API decides the sets and the list; this builds the rows, the picks,
// the asks and the words (plain TS, so the sheet stays thin).
// Spec: agent-os/specs/2026-12-19-0131-saved-sets-picker
import type { ApiResult, Calendar, JobStatus, SavedFilter } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  filtersChip,
  jobsQuery,
  noPicks,
  pickChips,
  pickSet,
  picksOf,
  pressSaveCurrent,
  type SearchContext,
  type SearchPicks,
  savedSetSummary,
  savedSetsQuery,
  savedSetsView,
  saveToggle,
  type TechPick,
  techChoices,
} from "./search";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const SECOND_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000c";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const OTHER_TECH = "0193b6a0-7c00-7000-8000-0000000000a9";

// Wednesday 2026-11-18 in Chicago (standard time since Nov 1).
const ctx: SearchContext = {
  businessId: BUSINESS,
  timeZone: "America/Chicago",
  today: "2026-11-18",
};
const NOVEMBER = { from: "2026-11-01T05:00:00.000Z", to: "2026-12-01T06:00:00.000Z" };
const OPEN_STATUSES: JobStatus[] = ["new", "offered", "accepted", "on_the_way", "arrived"];

const dani: TechPick = { id: DANI, name: "Dani" };
const mike: TechPick = { id: MIKE, name: "Mike" };
const techs: TechPick[] = [dani, mike];
const TECH = ["job.accept", "job.update_status", "job.close"];

const picks = (parts: Partial<SearchPicks> = {}): SearchPicks => ({ ...noPicks(), ...parts });

const savedSet = (parts: Partial<SavedFilter> = {}): SavedFilter => ({
  id: "0193b6a0-7c00-7000-8000-000000000301",
  businessId: BUSINESS,
  name: "Dani, cash",
  filters: {},
  updatedAt: "2026-12-15T10:00:00.000Z",
  ...parts,
});

// The sheet doesn't load in node, so it is read from disk. The app has no @types/node.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };
const read = (path: string) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
/** B505: Saved sets is a button of the filter sheet, for everyone who can open it. */
const savedSetsInFilters = /\bt\("search\.savedSets\.title"\)/;

const saved = (set: SavedFilter) =>
  vi.fn(
    async (): Promise<ApiResult<{ savedFilter: SavedFilter }>> => ({
      ok: true,
      value: { savedFilter: set },
    }),
  );

describe("the way in", () => {
  it("given the filter sheet, when it shows, then a “Saved sets” button is in it, and the Jobs title row has no bookmark (B505)", () => {
    const sheet = read("./components/FilterSheet.tsx");
    const tab = read("../../app/(tabs)/jobs.tsx");

    expect(sheet).toMatch(savedSetsInFilters);
    expect(tab).not.toContain("SavedSetsButton");
  });

  it("given the Saved sets button, when it is pressed, then the Saved sets sheet opens with “Saved sets” and, with none yet, how to get one", () => {
    const sets: SavedFilter[] = [];

    const sheet = savedSetsView(sets, noPicks(), techs);

    expect(sheet.title).toBe("Saved sets");
    expect(sheet.subtitle).toBe("None yet. Pick some filters, then save them here.");
  });
});

describe("Saved sets sheet", () => {
  it("given three saved sets, when the sheet shows, then it lists them in the order the API answers (last changed first), each with its name and summary", () => {
    const sets = [
      savedSet({
        id: "0193b6a0-7c00-7000-8000-000000000303",
        name: "Mike this week",
        filters: { techIds: [MIKE], date: "this_week" },
        updatedAt: "2026-12-17T10:00:00.000Z",
      }),
      savedSet({
        id: "0193b6a0-7c00-7000-8000-000000000301",
        name: "Done cash",
        filters: { statuses: ["done"], paymentMethods: ["cash"] },
        updatedAt: "2026-12-16T10:00:00.000Z",
      }),
      savedSet({
        id: "0193b6a0-7c00-7000-8000-000000000302",
        name: "Dani",
        filters: { techIds: [DANI] },
        updatedAt: "2026-12-15T10:00:00.000Z",
      }),
    ];

    const sheet = savedSetsView(sets, noPicks(), techs);

    expect(sheet.rows).toEqual([
      {
        id: "0193b6a0-7c00-7000-8000-000000000303",
        name: "Mike this week",
        summary: "Tech: Mike, This week",
      },
      {
        id: "0193b6a0-7c00-7000-8000-000000000301",
        name: "Done cash",
        summary: "Status: Done, Payment: Cash, Any time",
      },
      {
        id: "0193b6a0-7c00-7000-8000-000000000302",
        name: "Dani",
        summary: "Tech: Dani, Any time",
      },
    ]);
  });

  it("given a saved set, when the sheet shows, then its line says what the sets are for", () => {
    expect(savedSetsView([savedSet({})], noPicks(), techs).subtitle).toBe(
      "Filters you use often, one press away.",
    );
  });

  it("given sets that aren't read yet or a read that failed, when the sheet shows, then it never says there are none", () => {
    expect(savedSetsView(null, noPicks(), techs).subtitle).toBe(
      "Filters you use often, one press away.",
    );
    expect(savedSetsView([], noPicks(), techs).subtitle).toBe(
      "None yet. Pick some filters, then save them here.",
    );
  });

  it("given a set with tech Mike and this week, when its summary shows, then it reads “Tech: Mike, This week”", () => {
    const set = savedSet({ filters: { techIds: [MIKE], date: "this_week" } });

    const summary = savedSetSummary(set, techs);

    expect(summary).toBe("Tech: Mike, This week");
  });

  it("given a set with status Done, payment Cash and no date, when its summary shows, then it reads “Status: Done, Payment: Cash, Any time”", () => {
    const set = savedSet({ filters: { statuses: ["done"], paymentMethods: ["cash"] } });

    const summary = savedSetSummary(set, techs);

    expect(summary).toBe("Status: Done, Payment: Cash, Any time");
  });

  it("given no saved sets, when the sheet shows, then only the title, subtitle and Save current filters show", () => {
    const picked = picks({ tech: dani });

    const sheet = savedSetsView([], picked, techs);

    expect(sheet).toEqual({
      title: "Saved sets",
      subtitle: "None yet. Pick some filters, then save them here.",
      rows: [],
      save: "Save current filters",
      saving: false,
    });
  });

  it("given the sheet, when it shows, then there is no rename or delete hint", () => {
    const sets = [savedSet({ filters: { techIds: [DANI] } })];

    const sheet = savedSetsView(sets, picks({ tech: dani }), techs);

    expect(JSON.stringify(sheet)).not.toMatch(/swipe|rename|delete/i);
  });

  it("given a save is running, when the sheet shows, then the Save current filters button waits (a double tap sends one save)", () => {
    const picked = picks({ tech: dani });

    const sheet = savedSetsView([], picked, techs, true);

    expect(sheet.save).toBe("Save current filters");
    expect(sheet.saving).toBe(true);
  });
});

describe("pick a set", () => {
  it("given a set with tech Dani, cash and this month, when it is picked, then the sheet closes and the list asks `searchJobs` with `techIds` [Dani], `paymentMethods` [cash] and `from`/`to` of this month in the business time zone", () => {
    const set = savedSet({
      filters: { techIds: [DANI], paymentMethods: ["cash"], date: "this_month" },
    });

    const picked = pickSet(set, techs, "");
    const body = jobsQuery(ctx, picked.picks, picked.q);

    expect(body).toEqual({
      businessId: BUSINESS,
      techIds: [DANI],
      paymentMethods: ["cash"],
      ...NOVEMBER,
    });
  });

  it("given a set saved as “this_week”, when it is picked in a later week, then `from`/`to` are the week it is picked in", () => {
    const set = savedSet({ filters: { date: "this_week" } });
    // Wednesday 2026-12-02: two weeks after the set could have been saved.
    const later: SearchContext = { ...ctx, today: "2026-12-02" };

    const picked = picksOf(set, techs);
    const body = jobsQuery(later, picked, "");

    // Monday 2026-11-30 to Monday 2026-12-07, midnight in Chicago (UTC-6).
    expect(picked.date).toBe("this_week");
    expect(body).toMatchObject({
      from: "2026-11-30T06:00:00.000Z",
      to: "2026-12-07T06:00:00.000Z",
    });
  });

  it("given a set is picked, when the list shows, then the chips read “Filters, N” and one chip per pick, as picks made in the filter sheet", () => {
    const set = savedSet({
      filters: { techIds: [DANI], paymentMethods: ["cash"], date: "this_month" },
    });
    const madeInSheet = picks({ tech: dani, payment: "cash", date: "this_month" });

    const picked = picksOf(set, techs);

    expect(picked).toEqual(madeInSheet);
    expect(filtersChip(picked)).toBe("Filters, 3");
    expect(pickChips(picked, ctx)).toEqual(["November", "Dani", "Cash"]);
  });

  it("given a set with status Open, when it is picked, then the list asks with every status before a close (as the Open chip)", () => {
    const set = savedSet({ filters: { statuses: [...OPEN_STATUSES] } });

    const picked = picksOf(set, techs);
    const body = jobsQuery(ctx, picked, "");

    expect(picked.status).toBe("open");
    expect(pickChips(picked, ctx)).toEqual(["Open"]);
    expect(body).toEqual({ businessId: BUSINESS, statuses: OPEN_STATUSES });
  });

  it("given typed search text, when a set is picked, then the search text stays", () => {
    const set = savedSet({ filters: { techIds: [DANI] } });

    const picked = pickSet(set, techs, "lockout");
    const body = jobsQuery(ctx, picked.picks, picked.q);

    expect(picked.q).toBe("lockout");
    expect(body).toEqual({ businessId: BUSINESS, q: "lockout", techIds: [DANI] });
  });

  it("given a set whose tech is not among the calendar techs, when it is picked, then the list still asks with that tech id and the chip reads “Technician”", () => {
    const set = savedSet({ filters: { techIds: [OTHER_TECH] } });

    const picked = picksOf(set, techs);
    const body = jobsQuery(ctx, picked, "");

    expect(body).toEqual({ businessId: BUSINESS, techIds: [OTHER_TECH] });
    expect(pickChips(picked, ctx)).toEqual(["Technician"]);
  });

  it("given a set holding more than one value per group (not saved by the phone), when it is picked, then the list keeps one pick per group as the filter sheet: the first tech and payment, and no status pick for a list no chip matches", () => {
    const set = savedSet({
      filters: {
        techIds: [DANI, OTHER_TECH],
        paymentMethods: ["cash", "card"],
        statuses: ["done", "canceled"],
      },
    });

    const picked = picksOf(set, techs);
    const body = jobsQuery(ctx, picked, "");

    expect(picked).toEqual(picks({ tech: dani, payment: "cash" }));
    expect(body).toEqual({ businessId: BUSINESS, techIds: [DANI], paymentMethods: ["cash"] });
  });
});

describe("Save current filters", () => {
  it("given picks Dani and Cash on the list, when Save current filters is pressed, then `saveFilters` is sent with name “Dani, cash” and those filters (date relative, not fixed dates), and the sheet lists the new set", async () => {
    const picked = picks({ tech: dani, payment: "cash" });
    const newSet = savedSet({
      name: "Dani, cash",
      filters: { techIds: [DANI], paymentMethods: ["cash"] },
    });
    // The fake API keeps the sets; the hook refetches them after a save.
    const store: SavedFilter[] = [];
    const save = vi.fn(async (): Promise<ApiResult<{ savedFilter: SavedFilter }>> => {
      store.unshift(newSet);
      return { ok: true, value: { savedFilter: newSet } };
    });

    const shown = await pressSaveCurrent({ ctx, picks: picked, save });
    const dated = await pressSaveCurrent({ ctx, picks: { ...picked, date: "this_month" }, save });
    const sheet = savedSetsView(store, picked, techs);

    expect(save).toHaveBeenNthCalledWith(1, {
      businessId: BUSINESS,
      name: "Dani, cash",
      filters: { techIds: [DANI], paymentMethods: ["cash"] },
    });
    expect(save).toHaveBeenNthCalledWith(2, {
      businessId: BUSINESS,
      name: "Dani, cash, this month",
      filters: { techIds: [DANI], paymentMethods: ["cash"], date: "this_month" },
    });
    expect(shown).toEqual({ message: null, sheetOpen: true });
    expect(dated.message).toBeNull();
    expect(sheet.rows[0]).toEqual({
      id: newSet.id,
      name: "Dani, cash",
      summary: "Tech: Dani, Payment: Cash, Any time",
    });
  });

  it("given no picks on the list, when the sheet shows, then there is no Save current filters button", () => {
    const sets = [savedSet({ filters: { techIds: [DANI] } })];

    const sheet = savedSetsView(sets, noPicks(), techs);

    expect(sheet.save).toBeNull();
  });

  it("given a save answered 422, when Save current filters is pressed, then the sheet says “You keep 20 saved filters already” and stays open", async () => {
    const save = vi.fn(
      async (): Promise<ApiResult<{ savedFilter: SavedFilter }>> => ({
        ok: false,
        status: 422,
        error: { code: "too_many_saved_filters", message: "Too many" },
      }),
    );

    const shown = await pressSaveCurrent({ ctx, picks: picks({ tech: dani }), save });

    expect(shown).toEqual({ message: "You keep 20 saved filters already", sheetOpen: true });
  });

  it("given a save that fails another way, when Save current filters is pressed, then the sheet says the filters couldn't be saved and stays open", async () => {
    const answered = vi.fn(
      async (): Promise<ApiResult<{ savedFilter: SavedFilter }>> => ({
        ok: false,
        status: 500,
        error: { code: "internal", message: "Something went wrong" },
      }),
    );
    const thrown = vi.fn(async (): Promise<ApiResult<{ savedFilter: SavedFilter }>> => {
      throw new TypeError("Network request failed");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const first = await pressSaveCurrent({ ctx, picks: picks({ tech: dani }), save: answered });
    const second = await pressSaveCurrent({ ctx, picks: picks({ tech: dani }), save: thrown });

    expect(first.sheetOpen).toBe(true);
    expect(first.message).toMatch(/couldn't be saved/);
    expect(second.sheetOpen).toBe(true);
    expect(second.message).toMatch(/couldn't be saved/);
  });
});

describe("permissions", () => {
  it("given a tech, when they open the Jobs tab, then the filter sheet has Saved sets and they can pick and save sets (every member may save, B153)", async () => {
    const tech = TECH;
    const set = savedSet({ filters: { paymentMethods: ["cash"] } });
    const save = saved(set);

    const sheet = read("./components/FilterSheet.tsx");
    const picked = pickSet(set, techChoices(tech, undefined), "");
    const shown = await pressSaveCurrent({ ctx, picks: picked.picks, save });

    expect(sheet).toMatch(savedSetsInFilters);
    expect(picked.picks).toEqual(picks({ payment: "cash" }));
    expect(save).toHaveBeenCalledOnce();
    expect(shown.message).toBeNull();
  });

  it("Given the owner is in the list of technicians, then they read as Owned by you, as on the web", () => {
    const calendar = {
      techs: [
        { id: DANI, name: "Dani" },
        { id: MIKE, name: "Mike" },
      ],
    } as Calendar;

    const techs = techChoices(["job.view_all"], calendar, MIKE);

    expect(techs?.map(({ name }) => name)).toEqual(["Dani", "Owned by you"]);
  });

  it("given a tech picks a set holding another tech's id, when the list loads, then it shows only the tech's own jobs (`searchJobs` re-filters; no new access in the app)", () => {
    const tech = TECH;
    const set = savedSet({ filters: { techIds: [OTHER_TECH] } });

    const picked = picksOf(set, techChoices(tech, undefined));
    const body = jobsQuery(ctx, picked, "");

    // The app only passes the id on; the API's own-jobs rule (B153 HTTP tests) decides the rows.
    expect(body).toEqual({ businessId: BUSINESS, techIds: [OTHER_TECH] });
    expect(pickChips(picked, ctx)).toEqual(["Technician"]);
  });

  it("given a person in businesses A and B, when the sheet lists sets on A's Jobs tab, then it asks `listSavedFilters` with A's `businessId` only", () => {
    const onA = ctx;

    const ask = savedSetsQuery(onA);

    expect(ask).toEqual({ businessId: BUSINESS });
    expect(JSON.stringify(ask)).not.toContain(SECOND_BUSINESS);
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595).
describe("odd characters in a saved filter's name (B595)", () => {
  it("Given a tech whose saved name has an odd character, when filters with that tech are saved, then the name sent is clean and is the one the toggle shows", async () => {
    const save = vi.fn(async () => ({ ok: true as const, value: { savedFilter: savedSet() } }));
    const picked = picks({ tech: { id: DANI, name: "Dani\tReyes \ud83d" }, payment: "cash" });

    const toggle = saveToggle(picked, []);
    await pressSaveCurrent({ ctx, picks: picked, save });

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Dani Reyes, cash" }));
    expect(toggle?.label).toContain("Dani Reyes, cash");
    expect(toggle?.label).not.toContain("\t");
  });
});
