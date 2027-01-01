// Spec: agent-os/specs/2026-12-22-2301-get-started-card (every phone line of acceptance.md).
// Design: design/v4/v0-release/phone-get-started.png (294:732). The card's logic is plain .ts
// (get-started.ts); the hook and the components only draw it, so they are checked on disk.
// How one row looks and is read aloud: packages/ui/src/components/StepRow.test.tsx.
import {
  type ApiClient,
  type ApiResult,
  type BusinessActions,
  codeOf,
  type GetStarted,
  type GetStartedStepKey,
  getStartedStepKeys,
  type RouteContract,
} from "@jovi/shared";
import {
  environmentManager,
  onlineManager,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStartedOptions, getStartedView, hideFlow, mayShowGetStarted } from "./get-started";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const read = (path: string) => fs.readFileSync(new URL(path, import.meta.url), "utf8");

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const MINUTE = 60_000;
const HIDE_FAILED = "Couldn't hide this. Try again.";

const OWNER = ["business.manage", "team.manage", "job.create", "job.view_all", "balance.view_all"];
const businesses = (actions = OWNER) => ({ [A]: actions, [B]: OWNER }) as BusinessActions;
const without = (action: string) => businesses(OWNER.filter((one) => one !== action));

type Answer = ApiResult<unknown>;
const ok = (value: unknown) => ({ ok: true, value }) as Answer;
const failed = (code: string, status = 500) =>
  ({ ok: false, status, error: { code, message: code } }) as Answer;

/** The API's checklist with these steps done; `show` as the API counts it. */
function checklist(done: readonly GetStartedStepKey[], hidden = false): GetStarted {
  const allDone = done.length === getStartedStepKeys.length;
  return {
    steps: getStartedStepKeys.map((key) => ({ key, done: done.includes(key) })),
    doneCount: done.length,
    allDone,
    hidden,
    show: !hidden && !allDone,
  };
}
const TWO_DONE = ["job_types_and_split", "invite_tech"] as const;
const THREE_DONE = [...TWO_DONE, "create_job"] as const;

/** The card of a checklist that was read. */
function viewOf(data: GetStarted, held = businesses()) {
  const view = getStartedView({ data, errorCode: null }, A, held);
  if (!view) throw new Error("no card");
  return view;
}
const stepOf = (view: ReturnType<typeof viewOf>, key: GetStartedStepKey) => {
  const found = view.steps.find((one) => one.key === key);
  if (!found) throw new Error(`no step ${key}`);
  return found;
};

/** An answer that comes when the test says so. */
function later() {
  let resolve: (result: Answer) => void = () => undefined;
  const promise = new Promise<Answer>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** What the fake API holds, per business. */
const world = {
  started: (_businessId: string): Answer | Promise<Answer> => ok(checklist(TWO_DONE)),
  hide: (_businessId: string): Answer | Promise<Answer> => ok(checklist(TWO_DONE, true)),
};
let calls: { route: string; businessId: string | undefined; steps?: string | undefined }[] = [];
const api = {
  call: (async (
    route: RouteContract,
    input: { query?: { businessId: string; steps?: string }; body?: { businessId: string } },
  ) => {
    const businessId = (input.query ?? input.body)?.businessId ?? "";
    calls.push({ route: route.id, businessId, steps: input.query?.steps });
    return route.id === "hideGetStarted" ? world.hide(businessId) : world.started(businessId);
  }) as unknown as ApiClient["call"],
};
const callsOf = (route: string) => calls.filter((one) => one.route === route);
const reads = () => callsOf("getGetStarted").length;

let client: QueryClient;
let stops: (() => void)[] = [];

const wait = (ms = 5) => vi.advanceTimersByTimeAsync(ms);

/** One business's card on Today: its read as the hook asks it, and what shows. */
async function open(businessId = A, held = businesses()) {
  const front = { focused: true, appActive: true };
  const options = (view = front) =>
    getStartedOptions(api, businessId, { ...view, businesses: held });
  const observer = new QueryObserver(client, options());
  const stop = observer.subscribe(() => undefined);
  stops.push(stop);
  await wait();
  return {
    card: () => {
      const { data, error } = observer.getCurrentResult();
      return getStartedView({ data, errorCode: codeOf(error) }, businessId, held);
    },
    /** Today loses or gets the focus, or the app goes back or comes to the front. */
    move: async (change: Partial<typeof front>) => {
      observer.setOptions(options({ ...front, ...change }));
      await wait();
    },
    refetch: () => void observer.refetch(),
    hide: hideFlow({ api, client, businessId }),
    leave: stop,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  // TanStack Query sets no timers in node, which it takes for a server.
  environmentManager.setIsServer(() => false);
  calls = [];
  stops = [];
  world.started = () => ok(checklist(TWO_DONE));
  world.hide = () => ok(checklist(TWO_DONE, true));
  // One try more on failure, as the app's QueryProvider.
  client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } });
});

afterEach(() => {
  for (const stop of stops) stop();
  client.clear();
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

describe("get started card on the phone", () => {
  it('Given `show` is true with 2 steps done, when Today opens, then the card says "Get started" and "2 of 5 done", the progress bar is at 2 of 5, and the 5 steps are in the API\'s order', async () => {
    const today = await open();

    const card = today.card();

    expect(calls).toEqual([{ route: "getGetStarted", businessId: A, steps: "with_address" }]);
    expect(card?.title).toBe("Get started");
    expect(card?.line).toContain("2 of 5 done");
    expect(card?.progress).toEqual({ value: 2, max: 5 });
    expect(card?.hideLabel).toBe("Hide get started");
    expect(card?.steps.map((one) => [one.number, one.title])).toEqual([
      [1, "Check your job types and split"],
      [2, "Invite your first tech"],
      [3, "Create your first job"],
      [4, "Close your first job"],
      [5, "Settle up with a tech"],
    ]);
  });

  // B537. Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
  it("Given the phone's Today, when it reads get started, then it asks with `steps=with_address`; given 3 steps come, then the card shows those 3", async () => {
    const three = ["job_types_and_split", "create_job", "close_job"] as const;
    world.started = () =>
      ok({
        steps: three.map((key) => ({ key, done: key === "job_types_and_split" })),
        doneCount: 1,
        allDone: false,
        hidden: false,
        show: true,
      } satisfies GetStarted);

    const today = await open();

    const card = today.card();
    expect(callsOf("getGetStarted").map((one) => one.steps)).toEqual(["with_address"]);
    expect(card?.steps.map((one) => one.key)).toEqual([...three]);
    expect(card?.line).toContain("1 of 3 done");
    expect(card?.progress).toEqual({ value: 1, max: 3 });
  });

  it('Given the first job is not created, then the line says "about 5 minutes"; given it is, then it does not', () => {
    const before = viewOf(checklist(TWO_DONE)).line;

    const after = viewOf(checklist(THREE_DONE)).line;

    expect(before).toBe("2 of 5 done, about 5 minutes");
    expect(after).toBe("3 of 5 done");
  });

  it("Given a done step, then it is marked done (phone: read aloud as done) and opens nothing", () => {
    const step = stepOf(viewOf(checklist(TWO_DONE)), "invite_tech");

    expect(step.done).toBe(true);
    expect(step.label).toMatch(/^Invite your first tech\b.*\bdone$/i);
    expect(step.start).toBeNull();
    expect(step.opens).toBeNull();
  });

  it("Given open steps, then only the first has Start, and its name also says the step; the later ones open too", () => {
    const view = viewOf(checklist(TWO_DONE));

    const starts = view.steps.filter((one) => one.start !== null);

    expect(starts.map((one) => one.key)).toEqual(["create_job"]);
    expect(starts[0]?.start?.text).toBe("Start");
    expect(starts[0]?.start?.label).toMatch(/Start.*Create your first job/);
    expect(stepOf(view, "close_job").opens).not.toBeNull();
    expect(stepOf(view, "settle_up").opens).not.toBeNull();
  });

  it("Given the first open step can't be opened by this person, then Start is on the next one they can open", () => {
    const view = viewOf(checklist(TWO_DONE), without("job.create"));

    const starts = view.steps.filter((one) => one.start !== null);

    expect(starts.map((one) => one.key)).toEqual(["close_job"]);
    expect(starts[0]?.start?.label).toMatch(/Start.*Close your first job/);
    expect(starts[0]?.opens).toBe("/jobs");
  });

  it("Given steps done out of order (a job but no invite), then Start is on the first open one", () => {
    const view = viewOf(checklist(["job_types_and_split", "create_job"]));

    const starts = view.steps.filter((one) => one.start !== null);

    expect(starts.map((one) => one.key)).toEqual(["invite_tech"]);
  });

  it.each([
    ["hidden", checklist(TWO_DONE, true)],
    ["all done", checklist(getStartedStepKeys)],
  ])("Given `show` is false (%s), then there is no card and no gap", (_case, data) => {
    const view = getStartedView({ data, errorCode: null }, A, businesses());

    // The component draws null for it: the list's gap is only between boxes that are there.
    expect(view).toBeNull();
    expect(read("./components/GetStartedCard.tsx")).toMatch(/return null;/);
  });

  it("Given the card shows, then the mascot looks over it, so he goes with it (B541)", () => {
    const source = read("./components/GetStartedCard.tsx");

    expect(source.indexOf("<MascotPeek>")).toBeGreaterThan(source.indexOf("return null;"));
    expect(source).toMatch(/<MascotPeek>\s*<Card>/);
  });

  it("Given the phone, when each step is pressed, then `/job-types/<id>`, `/team/invite/<id>`, New job for this business, the Jobs tab or the Money tab opens", () => {
    const view = viewOf(checklist([]));

    const opens = view.steps.map((one) => one.opens);

    expect(opens).toEqual([
      `/job-types/${A}`,
      `/team/invite/${A}`,
      `/new-job?businessId=${A}`,
      "/jobs",
      "/money",
    ]);
    for (const file of [
      "job-types/[businessId]",
      "team/invite/[businessId]",
      "new-job",
      "(tabs)/jobs",
      "(tabs)/money",
    ]) {
      expect(fs.existsSync(new URL(`../../app/${file}.tsx`, import.meta.url)), file).toBe(true);
    }
  });
});

describe("get started on the phone: loading and failure", () => {
  it("Given the checklist is loading, then the board shows as usual and nothing stands in the card's place", async () => {
    world.started = () => new Promise<Answer>(() => undefined);

    const today = await open();

    expect(reads()).toBe(1);
    expect(today.card()).toBeNull();
    // The board never waits for the card: TodayScreen draws both, as parts of their own.
    expect(read("./components/BusinessBoard.tsx")).not.toMatch(/get-?started/i);
  });

  it("Given the first checklist read fails, then the board shows as usual, with no card and no error text", async () => {
    world.started = () => failed("internal");

    const today = await open();
    await wait(5000);

    expect(reads()).toBeGreaterThan(0);
    expect(today.card()).toBeNull();
  });

  it("Given a card on screen, when a later read fails, then the card stays as it was", async () => {
    const today = await open();
    const before = today.card();
    world.started = () => failed("internal");

    await wait(MINUTE + 5000);

    expect(reads()).toBeGreaterThan(1);
    expect(before).not.toBeNull();
    expect(today.card()).toEqual(before);
  });
});

describe("get started on the phone: Hide", () => {
  it("Given the card, when Hide is pressed, then `hideGetStarted` is sent for that business and the card goes on success", async () => {
    const answer = later();
    world.hide = () => answer.promise;
    const today = await open();

    const pressed = today.hide.press();
    await wait();
    const waiting = today.card();
    answer.resolve(ok(checklist(TWO_DONE, true)));
    const outcome = await pressed;

    expect(callsOf("hideGetStarted")).toEqual([{ route: "hideGetStarted", businessId: A }]);
    expect(waiting).not.toBeNull();
    expect(outcome).toEqual({ kind: "hidden" });
    expect(today.card()).toBeNull();
  });

  it("Given Hide is on its way, when it is pressed again, then nothing more is sent", async () => {
    world.hide = () => new Promise<Answer>(() => undefined);
    const today = await open();
    void today.hide.press();

    const second = await today.hide.press();

    expect(second).toEqual({ kind: "busy" });
    expect(callsOf("hideGetStarted")).toHaveLength(1);
  });

  it("Given Hide is on its way, then its button says busy until the answer", () => {
    const hook = read("./hooks/use-get-started.ts");

    // A second press changes nothing: only the press that was sent ends the busy state.
    expect(hook).toMatch(
      /setHiding\(true\);\s*const outcome = await flow\.press\(\);\s*if \(outcome\.kind === "busy"\) return;\s*setHiding\(false\);/,
    );
    expect(read("./components/GetStartedCard.tsx")).toMatch(/<IconButton[^>]*busy=\{hiding\}/);
  });

  it.each(["Hide fails", "the person is offline"])(
    'Given %s, then the card stays, says "Couldn\'t hide this. Try again.", Hide works again, and nothing is sent later on its own',
    async (why) => {
      const offline = why === "the person is offline";
      world.hide = () => (offline ? failed("service_unavailable", 503) : failed("internal"));
      const today = await open();
      onlineManager.setOnline(!offline);

      const pressed = today.hide.press();
      await wait(5000);
      const outcome = await pressed;
      const kept = today.card();
      world.hide = () => ok(checklist(TWO_DONE, true));
      onlineManager.setOnline(true);
      await wait(2 * MINUTE);
      const sent = callsOf("hideGetStarted").length;
      const again = await today.hide.press();

      expect(outcome).toEqual({ kind: "failed", line: HIDE_FAILED });
      expect(kept).not.toBeNull();
      expect(sent).toBe(1);
      expect(again).toEqual({ kind: "hidden" });
      expect(today.card()).toBeNull();
    },
  );

  it("Given a read that started before Hide, when it answers after, then the card does not come back", async () => {
    const today = await open();
    const late = later();
    world.started = () => late.promise;
    today.refetch();
    await wait();

    await today.hide.press();
    late.resolve(ok(checklist(TWO_DONE)));
    await wait();

    expect(reads()).toBe(2);
    expect(today.card()).toBeNull();
  });
});

describe("get started on the phone: refresh", () => {
  it.each([
    ["the owner comes back from a step's screen", { focused: false }],
    ["the app comes to the front", { appActive: false }],
  ])("Given %s, then the checklist is read again", async (_case, away) => {
    const today = await open();
    await today.move(away);
    world.started = () => ok(checklist(THREE_DONE));

    // Sooner than the app's 30 s of fresh data.
    await today.move({});

    expect(reads()).toBe(2);
    expect(today.card()?.line).toBe("3 of 5 done");
  });

  it.each([
    ["Today is not in front", { focused: false }],
    ["the app is in the back", { appActive: false }],
  ])(
    "Given the card stays on screen, then it is read every 60 s, never while %s",
    async (_case, away) => {
      const today = await open();
      await wait(MINUTE - 1000);
      const early = reads();
      await wait(2000);
      const minute = reads();

      await today.move(away);
      await wait(5 * MINUTE);

      expect(early).toBe(1);
      expect(minute).toBe(2);
      expect(reads()).toBe(2);
      expect(today.card()).not.toBeNull();
    },
  );

  it("Given Today's hook, then it knows whether Today is in front and the app is active", () => {
    const hook = read("./hooks/use-get-started.ts");

    expect(hook).toMatch(/useIsFocused\(\)/);
    expect(hook).toMatch(/useAppActive\(\)/);
    expect(hook).toMatch(/getStartedOptions\(/);
  });

  it("Given the last open step gets done, when the checklist is read, then the card goes", async () => {
    world.started = () => ok(checklist(getStartedStepKeys.slice(0, 4)));
    const today = await open();
    const before = today.card()?.line;
    world.started = () => ok(checklist(getStartedStepKeys));

    await wait(MINUTE);

    expect(before).toBe("4 of 5 done");
    expect(today.card()).toBeNull();
  });

  it("Given `show` is false, then it is not asked again during that visit; a new visit asks once", async () => {
    world.started = () => ok(checklist(TWO_DONE, true));
    const today = await open();
    await wait(3 * MINUTE);
    const visit = reads();
    today.leave();
    await wait();

    await open();
    await wait(3 * MINUTE);

    expect(visit).toBe(1);
    expect(reads()).toBe(2);
  });
});

describe("get started on the phone: permissions", () => {
  it("Given a person without `business.manage` in the business, a tech too, then the checklist is not asked and no card shows", async () => {
    const owner = await open(B);
    const asked = reads();

    const dispatcher = await open(A, without("business.manage"));
    const tech = await open(A, businesses(["job.accept", "job.update_status"]));
    await dispatcher.move({});
    await wait(2000);

    expect(owner.card()).not.toBeNull();
    expect(asked).toBe(1);
    expect(callsOf("getGetStarted").filter((one) => one.businessId === A)).toEqual([]);
    expect(dispatcher.card()).toBeNull();
    expect(tech.card()).toBeNull();
    // Even with an answer still held from before the permission went.
    const held = { data: checklist(TWO_DONE), errorCode: null };
    expect(getStartedView(held, A, without("business.manage"))).toBeNull();
  });

  it.each([
    ["team.manage", "job_types_and_split"],
    ["team.manage", "invite_tech"],
    ["job.create", "create_job"],
    ["job.view_all", "close_job"],
    ["balance.view_all", "settle_up"],
  ] as const)(
    "Given a step whose permission the person lacks (%s, %s), then the step shows without a button or link",
    (action, key) => {
      const allowed = stepOf(viewOf(checklist([])), key);

      const step = stepOf(viewOf(checklist([]), without(action)), key);

      expect(allowed.opens).not.toBeNull();
      expect(step.done).toBe(false);
      expect(step.start).toBeNull();
      expect(step.opens).toBeNull();
    },
  );

  it.each([
    ["permission_denied", 403],
    ["not_found", 404],
  ])(
    "Given a %s (%i) on a read or on Hide, then the card goes and is not asked again during that visit",
    async (code, status) => {
      const today = await open();
      const shown = today.card();
      world.started = () => failed(code, status);
      await wait(MINUTE);
      const afterRead = { card: today.card(), reads: reads() };
      await wait(3 * MINUTE);
      const readLater = reads();
      world.started = () => ok(checklist(TWO_DONE));
      world.hide = () => failed(code, status);
      const other = await open(B);
      const otherShown = other.card();
      const before = reads();

      const outcome = await other.hide.press();
      await wait(3 * MINUTE);

      expect(shown).not.toBeNull();
      expect(afterRead).toEqual({ card: null, reads: 2 });
      expect(readLater).toBe(2);
      expect(otherShown).not.toBeNull();
      expect(outcome.kind).not.toBe("failed");
      expect(other.card()).toBeNull();
      expect(reads()).toBe(before);
    },
  );

  it("Given the phone with two businesses, then each has its own card over its own board, and hiding one keeps the other", async () => {
    world.started = (id) => ok(checklist(id === A ? TWO_DONE : THREE_DONE));
    const ofA = await open(A);
    const ofB = await open(B);
    const lines = [ofA.card()?.line, ofB.card()?.line];

    await ofA.hide.press();

    expect(lines).toEqual(["2 of 5 done, about 5 minutes", "3 of 5 done"]);
    expect(ofA.card()).toBeNull();
    expect(ofB.card()?.line).toBe("3 of 5 done");
    // Its place on the page, over the boards: today/today.test.ts (B352).
  });
});

// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings (B476), acceptance.md "Kept".
describe("Kept", () => {
  it("Given Get started's first two steps, then they still open Job types and the invite sheet of that business", () => {
    const view = getStartedView({ data: checklist([]), errorCode: null }, A, businesses());

    expect(view?.steps.slice(0, 2).map((step) => step.opens)).toEqual([
      `/job-types/${A}`,
      `/team/invite/${A}`,
    ]);
    expect(read("../../app/job-types/[businessId].tsx")).toMatch(/<JobTypesScreen\b/);
    expect(read("../../app/team/invite/[businessId].tsx")).toMatch(/<InviteScreen\b/);
  });
});

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B676): never two mascots.
describe("whether the card shows, or may soon", () => {
  const says = (
    data: GetStarted | undefined,
    errorCode: string | null = null,
    held = businesses(),
  ) => mayShowGetStarted({ data, errorCode }, A, held);

  it("Given an owner, then yes while it is read and while it shows, no once hidden or when the read failed", () => {
    const answers = [
      says(undefined),
      says(checklist(TWO_DONE)),
      says({ ...checklist(TWO_DONE), show: false }),
      says(undefined, "internal_error"),
    ];

    expect(answers).toEqual([true, true, false, false]);
  });

  it("Given someone who never gets the card, then no", () => {
    expect(says(undefined, null, without("business.manage"))).toBe(false);
  });
});
