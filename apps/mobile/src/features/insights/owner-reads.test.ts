// Spec: agent-os/specs/2026-12-24-0143-phone-insights (B461), "Month, states and layout" and "Permissions": the reads
// behind Insights, one tech and the four parts. Assumed besides the pages (insights.test.ts, tech-insights.test.ts):
//   ownerMonthOptions({ call, userId, businessId, month, techId, canOpen, isFront }): a query whose data is
//     getOwnerInsights' answer, or { refused: code } (own-pay.ts); techId null: the whole business
//   techPhoneOptions({ call, userId, businessId, techId, canOpen, isFront }): { phone, isOwner } from listMembers, phone
//     null when it is refused or not there; isOwner is for techOwnerOptions, which shares this read (B690). canOpen false: no `team.manage`
//   Both keys start with ownPayKey(userId)
import { codeOf, type OwnerInsights } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { BRIGHT, fail, fakeCall, ME, noAnswer, OTHER_PERSON, ok, settle } from "./fake-own-pay";
import { DANI, daniValue, decemberValue, finishedValue, MIKE } from "./fake-owner";
import { insightsPage, ownerMonthOptions, partPage, techPage, techPhoneOptions } from "./insights";
import { ownPayKey, readPayAgain } from "./own-pay";

const NOW = new Date("2026-12-22T18:00:00Z");
const base = { userId: ME, businessId: BRIGHT, canOpen: true, isFront: true };
type Read = Parameters<typeof insightsPage>[0]["read"];
const read = (parts: Partial<Read>): Read => ({
  data: undefined,
  errorCode: null,
  isPending: false,
  ...parts,
});
const readOf = (result: { data: unknown; error: unknown; isPending: boolean }): Read =>
  read({
    data: result.data as never,
    errorCode: result.error ? (codeOf(result.error) ?? "internal_error") : null,
    isPending: result.isPending,
  });
const pageOf = (one: Read, month: string | null = null) =>
  insightsPage({
    read: one,
    month,
    current: "2026-12",
    canOpen: true,
    canAddJob: true,
    now: NOW,
  });
const techOf = (one: Read, techId = DANI) =>
  techPage({ techId, read: one, month: null, canOpen: true, phone: null });
const partOf = (one: Read) => partPage({ part: "areas", read: one, month: null, canOpen: true });
/** All three pages with the same read. */
const bodies = (one: Read) => [pageOf(one).body, techOf(one).body, partOf(one).body];
const ask = (parts: Partial<Parameters<typeof ownerMonthOptions>[0]> & { call: never }) =>
  ownerMonthOptions({ ...base, month: null, techId: null, ...parts });

describe("month and states", () => {
  it("Given loading, offline or failed with nothing read, then the words show, with Try again for the last two; an answer already read stays, with a line over it", () => {
    const loading = bodies(read({ isPending: true }));
    const offline = bodies(read({ errorCode: "service_unavailable" }));
    const failed = bodies(read({ errorCode: "internal_error" }));
    const data = daniValue();
    const fresh = bodies(read({ data }));
    const kept = bodies(read({ data, errorCode: "service_unavailable" }));

    for (const one of loading) {
      expect(one).toEqual({ kind: "loading", text: expect.stringMatching(/\w/) });
    }
    for (const one of [...offline, ...failed]) {
      expect(one).toMatchObject({ kind: "failed", retry: "Try again" });
    }
    expect(offline).not.toEqual(failed);
    expect(fresh.map((one) => "stale" in one && one.stale)).toEqual([null, null, null]);
    expect(kept).toEqual(
      fresh.map((one) => ({ ...one, stale: expect.stringMatching(/offline|connection/i) })),
    );
  });

  it("Given another month or tech is loading, then no number of the last one shows under its name", async () => {
    const answers: (() => void)[] = [];
    const waits = (route: never, input: { query: Record<string, string | undefined> }) => {
      const { call } = fakeCall((_, query) => ok(query.techId ? daniValue() : decemberValue()));
      const send = () => (call as (...all: unknown[]) => unknown)(route, input);
      const isFirst = !input.query.month && input.query.techId !== MIKE;
      return isFirst ? send() : new Promise((resolve) => answers.push(() => resolve(send())));
    };
    const call = waits as never;
    const watch = (options: ReturnType<typeof ask>) =>
      new QueryObserver(new QueryClient(), { ...options, retry: false });
    const month = watch(ask({ call }));
    const tech = watch(ask({ call, techId: DANI }));
    const closes = [month, tech].map((one) => one.subscribe(() => undefined));
    await settle();
    const before = [
      pageOf(readOf(month.getCurrentResult())).body.kind,
      techOf(readOf(tech.getCurrentResult())).body.kind,
    ];

    month.setOptions({ ...ask({ call, month: "2026-11" }), retry: false });
    tech.setOptions({ ...ask({ call, techId: MIKE }), retry: false });
    await settle();
    const during = pageOf(readOf(month.getCurrentResult()), "2026-11");
    const other = techOf(readOf(tech.getCurrentResult()), MIKE);
    for (const answer of answers) answer();
    for (const close of closes) close();

    expect(before).toEqual(["month", "month"]);
    expect(during).toMatchObject({ month: { label: "November" }, body: { kind: "loading" } });
    expect(other).toMatchObject({ name: null, body: { kind: "loading" } });
    expect(JSON.stringify([during, other])).not.toMatch(/\$|Dani/);
  });

  it("Given the page shows again or the app comes to the front, then it is read again", async () => {
    const fake = fakeCall(() => ok(decemberValue()));
    const client = new QueryClient();
    const page = new QueryObserver(client, ask({ call: fake.call, isFront: false }));
    const close = page.subscribe(() => undefined);
    await settle();
    const inBack = fake.sent.length;

    page.setOptions(ask({ call: fake.call }));
    await settle();
    const inFront = fake.sent.length;
    await readPayAgain(client, ME);
    const shownAgain = fake.sent.length;
    close();

    expect([inBack, inFront, shownAgain]).toEqual([0, 1, 2]);
  });

  it("Given the arrows, then the month asked is sent; one too new for the business (400, path `month`) asks its current one", async () => {
    const fake = fakeCall((_, { month }) =>
      month === "2027-01"
        ? fail("validation_failed", 400, "month")
        : ok(month ? finishedValue("2026-11") : decemberValue()),
    );
    const client = new QueryClient();

    const november = await client.fetchQuery(ask({ call: fake.call, month: "2026-11" }));
    const tooNew = await client.fetchQuery(ask({ call: fake.call, month: "2027-01" }));

    expect((november as OwnerInsights).month).toBe("2026-11");
    expect((tooNew as OwnerInsights).month).toBe("2026-12");
    expect(fake.sent.map(({ query }) => query.month)).toEqual(["2026-11", "2027-01", undefined]);
  });
});

describe("Call", () => {
  const member = (userId: string, phone: string | null) => ({ userId, name: "Dani", phone });

  it("Given the owner's own page, then there is no Call: nobody calls themselves (B882)", async () => {
    const { call } = fakeCall(() => ok({ members: [member(ME, "+15125550101")] }));
    const page = new QueryObserver(
      new QueryClient(),
      techPhoneOptions({ ...base, call, techId: ME }),
    );
    const close = page.subscribe(() => undefined);
    await settle();
    close();

    expect(page.getCurrentResult().status).toBe("success");
    expect(page.getCurrentResult().data).toBeNull();
  });

  it("Given `team.manage` and a phone, then Call has it; else there is no Call, and the page still shows when that read fails", async () => {
    const members = [member(MIKE, "+15125550100"), member(DANI, "+15125550163")];
    const phoneOf = (answer: ReturnType<typeof ok>, techId = DANI) =>
      new QueryClient().fetchQuery({
        ...techPhoneOptions({ ...base, call: fakeCall(() => answer).call, techId }),
        retry: false,
      });
    const off = fakeCall(() => ok({ members }));

    const phones = [
      await phoneOf(ok({ members })),
      await phoneOf(ok({ members: [member(DANI, null)] })),
      await phoneOf(ok({ members: [] })),
      await phoneOf(fail("permission_denied", 403)),
    ];
    const failed = await phoneOf(noAnswer()).catch(codeOf);
    const closed = new QueryObserver(
      new QueryClient(),
      techPhoneOptions({ ...base, call: off.call, techId: DANI, canOpen: false }),
    ).subscribe(() => undefined);
    await settle();
    closed();

    expect(phones).toEqual([
      { phone: "+15125550163", isOwner: false },
      { phone: null, isOwner: false },
      { phone: null, isOwner: false },
      { phone: null },
    ]);
    expect(failed).toBe("service_unavailable");
    expect(off.sent).toEqual([]);
    expect(techOf(read({ data: daniValue() })).body.kind).toBe("month");
  });

  it("Given `team.manage` is taken away while the page is open, then the phone already read is gone", async () => {
    const { call } = fakeCall(() => ok({ members: [member(DANI, "+15125550163")] }));
    const phone = (canOpen: boolean) => techPhoneOptions({ ...base, call, techId: DANI, canOpen });
    const page = new QueryObserver(new QueryClient(), phone(true));
    const close = page.subscribe(() => undefined);
    await settle();
    const before = page.getCurrentResult().data;

    page.setOptions(phone(false));
    const after = page.getCurrentResult().data;
    close();

    expect(before).toBe("+15125550163");
    expect(after).toBeNull();
  });
});

describe("permissions", () => {
  it("Given `analytics.view_all` in no business, then `/insights` and its pages ask nothing", async () => {
    const fake = fakeCall(() => ok(decemberValue()));
    const client = new QueryClient();
    const closed = { call: fake.call, canOpen: false };
    const options = [
      ask(closed),
      ask({ ...closed, techId: DANI }),
      techPhoneOptions({ ...base, ...closed, techId: DANI }),
    ];

    const closes = options.map((one) =>
      new QueryObserver(client, one as never).subscribe(() => undefined),
    );
    await settle();
    for (const close of closes) close();

    expect(fake.sent).toEqual([]);
  });

  it("Given any ask, then it is for one business, with the tech only on that tech's page", async () => {
    const fake = fakeCall((_, { techId }) => ok(techId ? daniValue() : decemberValue()));
    const client = new QueryClient();

    await client.fetchQuery(ask({ call: fake.call }));
    await client.fetchQuery(ask({ call: fake.call, techId: DANI, month: "2026-12" }));

    expect(fake.sent).toEqual([
      { route: "getOwnerInsights", query: { businessId: BRIGHT } },
      { route: "getOwnerInsights", query: { businessId: BRIGHT, month: "2026-12", techId: DANI } },
    ]);
  });

  it.each([
    ["permission_denied", 403],
    ["forbidden", 403],
    ["no_business", 403],
    ["not_found", 404],
  ] as const)(
    "Given a 403 or 404, then no number stays on screen and none comes back when the next read fails (%s)",
    async (code, status) => {
      const answers = [ok(daniValue()), fail(code, status), noAnswer()];
      let turn = 0;
      const { call } = fakeCall(() => answers[turn] ?? noAnswer());
      const page = new QueryObserver(new QueryClient(), { ...ask({ call }), retry: false });
      const close = page.subscribe(() => undefined);
      const shown = () => readOf(page.getCurrentResult());
      await settle();
      const before = bodies(shown());

      const after = [];
      for (turn = 1; turn < answers.length; turn += 1) {
        await page.refetch();
        after.push([pageOf(shown()), techOf(shown()), partOf(shown())]);
      }
      close();

      expect(before.map(({ kind }) => kind)).toEqual(["month", "month", "part"]);
      const tech = status === 404 ? "missing" : "refused";
      for (const pages of after) {
        expect(pages.map(({ body }) => body.kind)).toEqual(["refused", tech, "refused"]);
        expect(JSON.stringify(pages)).not.toMatch(/\$|Dani|Austin/);
      }
    },
  );

  // The page's own state (its month) starts again too: owner-screens.test.ts.
  it("Given another person signs in, then no number, name or month of the first shows", async () => {
    const { call } = fakeCall((route) =>
      route === "listMembers" ? ok({ members: [] }) : ok(daniValue()),
    );
    const client = new QueryClient();
    const kept = { gcTime: Number.POSITIVE_INFINITY };
    const keysOf = (userId: string) => [
      ask({ call, userId }).queryKey,
      ask({ call, userId, techId: DANI }).queryKey,
      techPhoneOptions({ ...base, call, userId, techId: DANI }).queryKey,
    ];
    await client.fetchQuery({ ...ask({ call }), ...kept });
    await client.fetchQuery({ ...ask({ call, techId: DANI }), ...kept });
    await client.fetchQuery({ ...techPhoneOptions({ ...base, call, techId: DANI }), ...kept });

    const held = (userId: string) =>
      keysOf(userId).map((key) => client.getQueryData(key as readonly unknown[]));

    expect(held(ME)).not.toContain(undefined);
    expect(held(OTHER_PERSON)).toEqual([undefined, undefined, undefined]);
    for (const key of keysOf(ME)) expect(key.slice(0, 2)).toEqual([...ownPayKey(ME)]);
  });
});
