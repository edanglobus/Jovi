// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462), "States" and "Permissions": the reads behind My
// month, Compare and My week. Assumed besides the pages (my-month.test.ts, my-week.test.ts):
//   my-month.ts: ownMonthOptions({ call, userId, businessId, month, canOpen, isFront }), a query whose data is
//     getOwnMonth's answer; ownBalanceOptions (the same without `month`): { cents }, only the person's own row
//   my-week.ts: ownWeekOptions({ call, userId, businessId, day, canOpen, isFront })
//   A refused read (403, 404) is an answer, { refused: code }, so it takes the old one's place (B505)
import * as shared from "@jovi/shared";
import { codeOf } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  APEX,
  apexDecember,
  BRIGHT,
  december,
  fail,
  fakeCall,
  ME,
  noAnswer,
  november,
  OTHER_PERSON,
  OWN_SHOP,
  ok,
  settle,
  week,
} from "./fake-own-pay";
import { type MyMonthInput, myMonthPage, ownBalanceOptions, ownMonthOptions } from "./my-month";
import { myWeekPage, ownWeekOptions } from "./my-week";

type Read = NonNullable<MyMonthInput["reads"][string]>;
const read = (parts: Partial<Read>): Read => ({
  data: undefined,
  errorCode: null,
  isPending: false,
  ...parts,
});
const LOADING = read({ isPending: true });
const OFFLINE = read({ errorCode: "service_unavailable" });
const FAILED = read({ errorCode: "internal_error" });

const EMPLOYERS = [
  { id: BRIGHT, name: "Bright Home" },
  { id: APEX, name: "Apex" },
];
const pageOf = (reads: Record<string, Read>, parts: Partial<MyMonthInput> = {}) =>
  myMonthPage({
    employers: EMPLOYERS.filter(({ id }) => id in reads),
    picked: null,
    month: null,
    current: null,
    reads,
    balances: { [BRIGHT]: -31000, [APEX]: 18640 },
    settleUpOn: { [BRIGHT]: "2026-12-25", [APEX]: "2026-12-31" },
    ...parts,
  });

const base = { userId: ME, businessId: BRIGHT, canOpen: true, isFront: true };
const readOf = (result: { data: unknown; error: unknown; isPending: boolean }) => ({
  data: result.data as never,
  errorCode: result.error ? (codeOf(result.error) ?? "internal_error") : null,
  isPending: result.isPending,
});

describe("loading, offline and failed", () => {
  it("Given loading, offline or failed with nothing read, then the words show, with Try again for the last two; an answer already read stays, with a line over it", () => {
    const [loading, offline, failed] = [LOADING, OFFLINE, FAILED].map(
      (one) => pageOf({ [BRIGHT]: one }).body,
    );
    const fresh = pageOf({ [BRIGHT]: read({ data: december() }) }).body;
    const kept = pageOf({ [BRIGHT]: { ...OFFLINE, data: december() } }).body;

    expect(loading).toEqual({ kind: "loading", text: expect.stringMatching(/\w/) });
    expect(offline).toMatchObject({ kind: "failed", retry: "Try again" });
    expect(failed).toMatchObject({ kind: "failed", retry: "Try again" });
    expect(offline).not.toEqual(failed);
    expect(fresh).toMatchObject({ kind: "month", stale: null });
    expect(kept).toEqual({ ...fresh, stale: expect.stringMatching(/offline|connection/i) });
  });

  it("Given Compare with one employer loading or failed, then it waits for every employer: half a comparison misleads", () => {
    const bright = read({ data: december() });

    const bodies = [LOADING, FAILED].map((one) => pageOf({ [BRIGHT]: bright, [APEX]: one }));

    expect(bodies.map(({ body }) => body.kind)).toEqual(["loading", "failed"]);
    expect(bodies.every(({ chips }) => chips.length === 3)).toBe(true);
    expect(JSON.stringify(bodies)).not.toContain("$");
  });

  it("Given another month is loading, then no number of the month before shows under its name", async () => {
    let answer: (() => void) | undefined;
    const { call } = fakeCall((_, { month }) => ok(month ? november() : december()));
    const slow = (async (route: never, input: { query: { month?: string } }) => {
      if (input.query.month) await new Promise<void>((resolve) => (answer = resolve));
      return (call as (...all: unknown[]) => unknown)(route, input);
    }) as never;
    const options = (month: string | null) => ({
      ...ownMonthOptions({ ...base, call: slow, month }),
      retry: false,
    });
    const page = new QueryObserver(new QueryClient(), options(null));
    const close = page.subscribe(() => undefined);
    const shown = (month: string | null) =>
      pageOf({ [BRIGHT]: readOf(page.getCurrentResult()) }, { month, current: "2026-12" });
    await settle();
    const before = shown(null);

    page.setOptions(options("2026-11"));
    await settle();
    const during = shown("2026-11");
    answer?.();
    await settle();
    const after = shown("2026-11");
    close();

    expect(before.body.kind).toBe("month");
    expect(during.month.label).toBe("November");
    expect(during.body.kind).toBe("loading");
    expect(JSON.stringify(during)).not.toContain("$");
    expect(after.body).toMatchObject({ kind: "month", earned: { title: "$3,457" } });
  });

  it("Given a month too new for an employer (400, path `month`), then its current one is asked", async () => {
    const fake = fakeCall((_, { month }) =>
      month ? fail("validation_failed", 400, "month") : ok(december()),
    );

    const data = await new QueryClient().fetchQuery(
      ownMonthOptions({ ...base, call: fake.call, month: "2027-01" }),
    );

    expect(data).toEqual(december());
    expect(fake.sent.map(({ query }) => query.month)).toEqual(["2027-01", undefined]);
  });
});

describe("permissions", () => {
  const REFUSED = [
    ["forbidden", 403],
    ["permission_denied", 403],
    ["not_found", 404],
    ["no_business", 403],
  ] as const;

  it.each(REFUSED)(
    "Given a 403 or 404, then no number stays on screen and none comes back when the next read fails (%s)",
    async (code, status) => {
      const answers = [ok, () => fail(code, status), noAnswer];
      let turn = 0;
      const { call } = fakeCall((route) =>
        (answers[turn] ?? noAnswer)(route === "getOwnWeek" ? week() : december()),
      );
      const client = new QueryClient();
      const month = new QueryObserver<unknown>(client, {
        ...(ownMonthOptions({ ...base, call, month: null }) as object),
        queryKey: ownMonthOptions({ ...base, call, month: null }).queryKey,
        retry: false,
      });
      const own = new QueryObserver<unknown>(client, {
        ...(ownWeekOptions({ ...base, call, day: null }) as object),
        queryKey: ownWeekOptions({ ...base, call, day: null }).queryKey,
        retry: false,
      });
      const closes = [month, own].map((one) => one.subscribe(() => undefined));
      const shown = () => [
        pageOf({ [BRIGHT]: readOf(month.getCurrentResult()) }).body,
        myWeekPage({ read: readOf(own.getCurrentResult()), day: null }).body,
      ];
      await settle();
      const first = shown();

      const after = [];
      for (turn = 1; turn < answers.length; turn += 1) {
        await Promise.all([month.refetch(), own.refetch()]);
        after.push(...shown());
      }
      const memory = client
        .getQueryCache()
        .getAll()
        .map(({ state }) => state.data);
      for (const close of closes) close();

      const refused = { kind: "refused", text: "You can't see your numbers here any more" };
      expect(first.map(({ kind }) => kind)).toEqual(["month", "week"]);
      expect(after).toEqual([refused, refused, refused, refused]);
      expect(memory).toEqual([{ refused: code }, { refused: code }]);
    },
  );

  it("Given Compare and one employer refused, then its money, chip and name go and the other's page stays", () => {
    const refused = read({ data: { refused: "not_found" } });
    const reads = { [BRIGHT]: read({ data: december() }), [APEX]: refused };

    const pages = [null, "compare", APEX].map((picked) => pageOf(reads, { picked }));

    for (const page of pages) {
      expect(page.chips).toEqual([]);
      expect(page.body).toMatchObject({ kind: "month", earned: { title: "$2,179" } });
      expect(JSON.stringify(page)).not.toMatch(/Apex|1,147|186\.40/);
    }
  });

  it("Given every employer refused, then only the words show", () => {
    const refused = read({ data: { refused: "not_found" } });

    const page = pageOf({ [BRIGHT]: refused, [APEX]: refused });

    expect(page.chips).toEqual([]);
    expect(page.body.kind).toBe("refused");
    expect(JSON.stringify(page)).not.toMatch(/Bright|Apex|\$/);
  });

  // The page's own state (month, chip, week) starts again: screens.test.ts.
  it("Given another person signs in, then no number, month or chip of the first shows", async () => {
    const { call } = fakeCall((route) => {
      if (route === "getOwnWeek") return ok(week());
      return ok(route === "getOwnMonth" ? december() : { balances: [] });
    });
    const client = new QueryClient();
    const keysOf = (userId: string) => [
      ownMonthOptions({ ...base, call, userId, month: null }).queryKey,
      ownWeekOptions({ ...base, call, userId, day: null }).queryKey,
      ownBalanceOptions({ ...base, call, userId }).queryKey,
    ];
    // Kept, however long the page itself would keep it.
    const kept = { gcTime: Number.POSITIVE_INFINITY };
    await client.fetchQuery({ ...ownMonthOptions({ ...base, call, month: null }), ...kept });
    await client.fetchQuery({ ...ownWeekOptions({ ...base, call, day: null }), ...kept });
    await client.fetchQuery({ ...ownBalanceOptions({ ...base, call }), ...kept });

    const read = (userId: string) => keysOf(userId).map((key) => client.getQueryData(key));

    expect(read(ME)).not.toContain(undefined);
    expect(read(OTHER_PERSON)).toEqual([undefined, undefined, undefined]);
  });

  it("Given any ask, then it has one `businessId`, only employers' ids, and no `techId`; of balances only the person's own row is used", async () => {
    const { balanceBusinesses } = shared as unknown as {
      balanceBusinesses(businesses: Record<string, string[]>): string[];
    };
    const row = (techId: string, balanceCents: number) => ({
      techId,
      techName: "Dani",
      balanceCents,
      jobs: 1,
      settledAt: null,
    });
    const fake = fakeCall((route, { businessId }) => {
      if (route === "listBalances") {
        return ok({ balances: [row(OTHER_PERSON, -99900), row(ME, -31000)] });
      }
      if (route === "getOwnWeek") return ok(week());
      return ok(businessId === APEX ? apexDecember() : december());
    });
    const client = new QueryClient();
    const employers = balanceBusinesses({
      [BRIGHT]: ["balance.view_own"],
      [APEX]: ["balance.view_own"],
      [OWN_SHOP]: ["balance.view_own", "balance.view_all"],
    });

    const balances = [];
    for (const businessId of employers) {
      const own = { ...base, call: fake.call, businessId };
      await client.fetchQuery(ownMonthOptions({ ...own, month: "2026-12" }));
      await client.fetchQuery(ownWeekOptions({ ...own, day: "2026-12-18" }));
      balances.push(await client.fetchQuery(ownBalanceOptions(own)));
    }

    const ask = (businessId: string) => [
      { route: "getOwnMonth", query: { businessId, month: "2026-12" } },
      { route: "getOwnWeek", query: { businessId, day: "2026-12-18" } },
      { route: "listBalances", query: { businessId } },
    ];
    expect(fake.sent).toEqual([...ask(BRIGHT), ...ask(APEX)]);
    expect(balances).toEqual([{ cents: -31000 }, { cents: -31000 }]);
  });

  it("Given an address with a business that is no employer, or the app in the back, then nothing is asked", async () => {
    const fake = fakeCall(() => ok(december()));
    const client = new QueryClient();
    const observe = (canOpen: boolean, isFront: boolean) => {
      const own = { ...base, call: fake.call, canOpen, isFront };
      const options = [
        ownMonthOptions({ ...own, month: null }),
        ownWeekOptions({ ...own, day: null }),
        ownBalanceOptions(own),
      ];
      return options.map((one) =>
        new QueryObserver(client, one as never).subscribe(() => undefined),
      );
    };

    const closes = [...observe(false, true), ...observe(true, false)];
    await settle();
    for (const close of closes) close();

    expect(fake.sent).toEqual([]);
  });
});
