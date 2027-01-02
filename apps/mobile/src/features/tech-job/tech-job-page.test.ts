// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B903), "The job page": the tech's job, and the owner's own job with the
// same next step, in the new look. The real pages run on the stand-in screen over a fake API.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  phoneIn,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { A, at, savedClose, savedMove, scheduled, TECH, workOf } from "../../../test/today.fake";
import { JobScreen } from "./screens/JobScreen";
import { placeOf } from "./tech-job-page";

const outbox = vi.hoisted(() => ({ items: [] as unknown[] }));
const phone = vi.hoisted(() => ({ status: "unavailable", dropped: [] as unknown[] }));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));
vi.mock("../next-time-note", () => ({ NextTimeCard: "NextTimeCard" }));
// The door requires its page on first render, which node can't: the real page is given here.
vi.mock("../owner-job", async () => ({
  ...(await vi.importActual<object>("../owner-job/screens/OwnerJobScreen")),
}));
vi.mock("../my-schedule", async () => {
  const { valueOrThrow } = await import("../auth");
  return {
    scheduleKey: ["mySchedule"],
    showMovedRow: async () => undefined,
    leaveSavedReads: async (...job: unknown[]) => void phone.dropped.push(job),
    readSavedJobWork: async (_userId: string, businessId: string, jobId: string) => {
      const input = { params: { jobId }, query: { businessId } };
      return { value: valueOrThrow((await seen.api("getJobWork", input)) as never), saved: true };
    },
  };
});
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: { status: async () => phone.status, ask: async () => "denied" },
}));
vi.mock("./hooks/use-business-name", () => ({ useBusinessName: () => "Key Pro" }));
vi.mock("./hooks/use-close-outbox", () => ({
  sendRound: () => undefined,
  useCloseOutbox: () => ({ items: outbox.items, outbox: {}, ready: true, broken: 0 }),
}));

const OWNER = [
  ...TECH,
  "job.view_all",
  "team.manage",
  "job.assign",
  "job.update_status",
  "job.close",
  "job.cancel",
];
const row = scheduled("c1", "17:15", { address: "14 Park Row, Springfield, NJ 07081" });
const work = {
  ...workOf(row, "Lucy Hale"),
  stepTimes: [{ to: "accepted", at: at("08:10") }],
  customFieldList: [{ key: "locks", label: "Locks", value: 3 }],
};
work.job = { ...work.job, notes: "Side gate sticks, lift it.", quotedPriceCents: 16000 };

async function openJob(routes: Parameters<typeof fakeRoutes>[0] = {}, job: object = {}) {
  const shown = { ...work, job: { ...work.job, ...job } };
  const api = fakeRoutes({
    getJobWork: () => good(shown),
    moveJobStatus: ({ body }) => good({ job: { ...shown.job, status: body?.status } }),
    ...routes,
  });
  const page = await open(() => jsx(JobScreen, { businessId: A, jobId: row.id }));
  const facts = () => page.parts("FactRow").map(({ label, value }) => [label, value]);
  return { page, api, facts };
}

const readAgain = async () => {
  await (seen.client as { invalidateQueries(): Promise<void> }).invalidateQueries();
  await settle();
};

beforeEach(async () => {
  phone.dropped = [];
  await start("2026-12-22T15:41:00.000Z");
  phoneIn("America/Chicago");
  seen.businesses = { [A]: TECH };
  outbox.items = [];
});
afterEach(async () => {
  await leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the tech's page", () => {
  it("Given an address, then the street is the title and the rest stands under it", async () => {
    const { page } = await openJob();

    expect(page.parts("TabPage")[0]).toMatchObject({
      title: "14 Park Row",
      subtitle: "Springfield, NJ 07081",
    });
    expect(page.words()).toContain("Job 1042");
    expect(placeOf("Elm St")).toEqual({ title: "Elm St", rest: undefined });
    expect(placeOf("דיסייף - Dsafe, Nakhal Poleg Street, Israel")).toEqual({
      title: "\u200eדיסייף - Dsafe",
      rest: "\u200eNakhal Poleg Street, Israel",
    });
    expect(placeOf(", Springfield")).toEqual({ title: ", Springfield", rest: undefined });
  });

  it("Given a price told, when the tech has the job, then You keep stands under it in green, as the API splits it, before they arrive too (B962)", async () => {
    const asked: unknown[] = [];
    const previewJobClose = ({ body }: { body?: object }) => {
      asked.push(body);
      return good({
        preview: { techPercent: 35, techShareCents: 5600, balanceChangeCents: -10400 },
      });
    };
    const { page, facts } = await openJob({ previewJobClose });

    expect(facts().slice(1, 3)).toEqual([
      ["Price told", "$160"],
      ["You keep", "$56"],
    ]);
    expect(page.parts("FactRow")[2]).toMatchObject({ isMine: true });
    expect(asked).toEqual([
      expect.objectContaining({ businessId: A, amountCents: 16000, parts: [] }),
    ]);
  });

  it("Given no price, a job with no split, or an answer that did not come, then You keep is not there (B962)", async () => {
    const own = { techPercent: 0, techShareCents: 0, balanceChangeCents: 0 };
    let asks = 0;
    const previewJobClose = () => {
      asks += 1;
      return good({ preview: own });
    };
    const noPrice = await openJob({ previewJobClose }, { quotedPriceCents: null });
    expect(noPrice.facts().map(([label]) => label)).not.toContain("You keep");
    expect(asks).toBe(0);
    await leave();
    const noSplit = await openJob({ previewJobClose });
    expect(noSplit.facts().map(([label]) => label)).not.toContain("You keep");
    await leave();
    const failed = await openJob({ previewJobClose: () => bad("service_unavailable") });
    expect(failed.facts().map(([label]) => label)).not.toContain("You keep");
    expect(failed.page.text()).not.toMatch(/try again|went wrong|no connection/i);
  });

  it("Given what to know, then Before you go in stands above the facts, with each field the office asked for", async () => {
    const { page, facts } = await openJob();
    const words = page.words();

    expect(words.indexOf("Before you go in")).toBeGreaterThan(-1);
    expect(words.indexOf("Before you go in")).toBeLessThan(words.indexOf("Price told"));
    expect(words).toEqual(expect.arrayContaining(["Side gate sticks, lift it.", "Locks", "3"]));
    expect(facts()).toEqual([
      ["Job", "Lockout"],
      ["Price told", "$160"],
      ["Customer", "Lucy Hale"],
      ["Time", "Today, 5:15 PM, about 1 hour"],
      ["Address", "14 Park Row, Springfield, NJ 07081"],
      ["Phone", expect.any(String)],
    ]);
    expect(page.text()).not.toMatch(/\bvan\b|stock/i);
  });

  it("Given each step, then the line shows it with its time, and one button is the next step", async () => {
    const { page, api } = await openJob();
    expect(page.parts("StepLine")).toEqual([
      expect.objectContaining({
        passed: 1,
        steps: [
          expect.objectContaining({ label: "Accepted", time: "8:10" }),
          expect.objectContaining({ time: undefined }),
          expect.objectContaining({ time: undefined }),
          expect.objectContaining({ time: undefined }),
        ],
      }),
    ]);

    await page.press("On my way");
    expect(api.asked("moveJobStatus")).toHaveLength(1);
    await leave();
    expect((await openJob({}, { status: "on_the_way" })).page.canPress("I'm here")).toBe(true);
    await leave();
    const arrived = await openJob({}, { status: "arrived" });
    await arrived.page.press("Close the job");
    expect(seen.router.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/close/[jobId]" }),
    );
  });

  it("Given the job went to someone else, when the signal goes after that, then nothing of the customer comes back", async () => {
    const { page, api } = await openJob();
    api.routes.getJobWork = () => bad("not_found", 404);
    await readAgain();
    expect(page.text()).not.toMatch(/Lucy Hale|14 Park Row/);

    api.routes.getJobWork = () => bad("service_unavailable");
    await readAgain();
    expect(page.text()).not.toMatch(/Lucy Hale|14 Park Row/);
  });

  it("Given a move that waits on the phone, then the line and the button go on from it, and the page says it waits", async () => {
    outbox.items = [savedMove(row, "on_the_way")];
    const { page } = await openJob();

    expect(page.parts("StepLine")[0]).toMatchObject({ passed: 2 });
    expect(page.canPress("I'm here")).toBe(true);
    expect(page.row("Status update pending")).toBeTruthy();
  });

  it("Given a close that waits on the phone, then there is no next step and the page says it is saved", async () => {
    outbox.items = [savedClose(row)];
    const { page } = await openJob({}, { status: "arrived" });

    expect(page.canPress("Close the job")).toBe(false);
    expect(page.words()).toContain("Close saved on this phone. It sends when you're back online.");
  });

  it("Given the customer was not told, then the page says so with Text and Call", async () => {
    const { page } = await openJob({
      getJobWork: () =>
        good({ ...work, customerNotTold: true, job: { ...work.job, status: "on_the_way" } }),
    });
    expect(page.words()).toEqual(
      expect.arrayContaining(["Tell Lucy you're on the way", "Lucy got no message from us."]),
    );
  });

  it("Given no name, no time and no price, then the facts say so and nothing is made up", async () => {
    const { facts } = await openJob({
      getJobWork: () =>
        good({
          ...work,
          customer: { ...work.customer, name: null },
          job: { ...work.job, scheduledAt: null, quotedPriceCents: null },
        }),
    });
    expect(facts().slice(0, 3)).toEqual([
      ["Job", "Lockout"],
      ["Price told", "No price yet"],
      ["Customer", expect.stringMatching(/512.*555/)],
    ]);
    expect(facts().map(([label]) => label)).not.toContain("Time");
  });

  it("Given work for two businesses, then the page says whose job it is; for one it doesn't", async () => {
    expect((await openJob()).facts().map(([label]) => label)).not.toContain("Business");
    await leave();
    seen.businesses = { [A]: TECH, other: TECH };
    expect((await openJob()).facts()).toContainEqual(["Business", "Key Pro"]);
  });

  it("Given the job is not theirs any more, then nothing of the customer is on the page", async () => {
    const { page } = await openJob({
      getJobWork: () => bad("not_found", 404),
      getCanceledJob: () => bad("not_found", 404),
    });
    expect(page.words()).toContain("This job is no longer yours or it was closed.");
    expect(page.text()).not.toMatch(/Lucy|Park Row/);
  });
});

describe("the owner's own job", () => {
  const me = () => seen.userId;
  const detail = (parts: object = {}) => ({
    ...work.job,
    jobType: { ...work.jobType, priceMinCents: null, priceMaxCents: null, durationMinutes: 60 },
    techId: me(),
    techName: "Sam Cole",
    customer: {
      id: "x",
      name: "Lucy Hale",
      phone: "+15125550101",
      address: row.address,
      notes: null,
    },
    customFieldList: [],
    openOffers: [],
    declinedTechIds: [],
    givenBack: null,
    customerNotTold: false,
    nextTimeNote: null,
    timeline: [],
    ...parts,
  });
  const routes = (parts: object = {}) => ({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobDetail: () => good({ job: detail(parts) }),
    previewJobPercent: () =>
      good({
        preview: {
          percent: 0,
          followPercent: 0,
          jobPercent: null,
          split: null,
          partsCents: 0,
          techName: "Sam Cole",
        },
      }),
    listMembers: () => good({ members: [{ userId: me(), roleKey: "owner" }] }),
    getFreeTechs: () => bad("not_found", 404),
  });
  beforeEach(() => {
    seen.businesses = { [A]: OWNER };
  });

  it("Given a job the owner does, then its page has the four tabs, and On my way, I'm here or Close the job", async () => {
    const { page, api } = await openJob(routes());
    expect(page.parts("Segmented")).toHaveLength(1);
    expect(page.parts("TabPage")[0]?.title).toBe("Lucy Hale");
    const before = api.asked("getJobDetail").length;

    await page.press("On my way");
    expect(api.asked("moveJobStatus")).toHaveLength(1);
    expect(api.asked("getJobDetail").length).toBeGreaterThan(before);
    // The read still says accepted: what the API just took is newer.
    expect(page.canPress("I'm here")).toBe(true);

    await leave();
    const arrived = await openJob(routes({ status: "arrived" }));
    await arrived.page.press("Close the job");
    expect(seen.router.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/close/[jobId]" }),
    );
  });

  it("Given a fast double press on On my way, then it isn't I'm here too, and later it can be pressed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { page, api } = await openJob(routes());
    await page.press("On my way");
    await page.press("I'm here");
    expect(api.asked("moveJobStatus")).toHaveLength(1);
    vi.setSystemTime(Date.now() + 700);
    await page.press("I'm here");
    expect(api.asked("moveJobStatus")).toHaveLength(2);
  });

  it("Given a job the owner does, then the customer canceled is there to press", async () => {
    const { page } = await openJob(routes());
    await page.press("Customer canceled");
    expect(seen.router.push).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ mode: "canceled" }) }),
    );
  });

  it.each([
    ["move", () => savedMove(row, "on_the_way")],
    ["close", () => savedClose(row)],
  ])(
    "Given a %s waits on the phone, then the office's changes wait too",
    async (_what, waiting) => {
      const later = { scheduledAt: at("20:00") };
      const shown = ["Change", "Do it now", "Close job", "Cancel job"];
      const { page } = await openJob(routes(later));
      expect(shown.filter(page.canPress)).toEqual(shown);

      await leave();
      outbox.items = [waiting()];
      const held = await openJob(routes(later));
      expect(shown.filter(held.page.canPress)).toEqual([]);
    },
  );

  it("Given a tech does the job, then the owner has no step to press", async () => {
    const { page } = await openJob(routes({ techId: "0193b6a0-7c00-7000-8000-0000000000d1" }));
    expect(page.canPress("On my way")).toBe(false);
  });

  it("Given a move that waits on the phone, then the page goes on from it", async () => {
    outbox.items = [savedMove(row, "on_the_way")];
    const { page } = await openJob(routes());
    expect(page.canPress("I'm here")).toBe(true);
    expect(page.row("Status update pending")).toBeTruthy();
  });

  it("Given no connection, then their job opens from the copy on this phone; one with no copy says there is no connection", async () => {
    const off = () => bad("service_unavailable");
    const lost = { getJobDetail: off, previewJobPercent: off, getBusinessTimeZone: off };
    const { page } = await openJob(lost);
    expect(page.parts("TabPage")[0]?.title).toBe("14 Park Row");
    expect(page.canPress("On my way")).toBe(true);

    await leave();
    const none = await openJob({ ...lost, getJobWork: off });
    expect(none.page.canPress("On my way")).toBe(false);
    expect(none.page.text()).not.toMatch(/Park Row/);
  });

  it("Given the API refused the job, then the copy on the phone leaves, and no connection doesn't bring it back", async () => {
    const { page, api } = await openJob(routes());
    api.routes.getJobDetail = () => bad("not_found", 404);
    await readAgain();
    expect(phone.dropped).toEqual([[me(), A, row.id]]);
    api.routes.getJobDetail = () => bad("service_unavailable");
    await readAgain();
    expect(page.text()).not.toMatch(/Lucy|Park Row/);
  });
});
