// Spec: agent-os/specs/2026-12-26-1930-job-page-actions, "Change the tech, phone" (B786), "Pick a map app, phone" (B787) and "Copy, phone"
// (B788) on the tech's job page. The real page runs on the stand-in screen over a fake API.
import type { JobWork } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { A, scheduled, TECH, workOf } from "./fake-today";
import { placeOf } from "./job-page";
import { JobScreen } from "./screens/JobScreen";

const closes = vi.hoisted(() => ({ waits: false }));
const copied = vi.hoisted(() => [] as string[]);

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
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
// The read goes to the fake API; the copy kept on the phone has its own tests.
vi.mock("../my-schedule", () => ({
  scheduleKey: ["mySchedule"],
  showMovedRow: async () => undefined,
  readSavedJobWork: async (_userId: string, businessId: string, jobId: string) => {
    const result = (await seen.api("getJobWork", { params: { jobId }, query: { businessId } })) as {
      value: unknown;
    };
    return { value: result.value, saved: false };
  },
}));
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: { status: async () => "unavailable" },
}));
vi.mock("./hooks/use-business-name", () => ({ useBusinessName: () => "Bright Home Services" }));
vi.mock("./hooks/use-close-outbox", () => ({
  sendRound: () => undefined,
  useCloseOutbox: () => ({ items: [], outbox: {} }),
}));
vi.mock("./close-outbox", async (original) => ({
  ...(await original<object>()),
  jobCloseState: () => ({ hideClose: closes.waits, showSaved: closes.waits }),
  moveOrSave: async () => ({ kind: "moved" }),
}));
vi.mock("./hooks/use-canceled-job", () => ({ useCanceledJob: () => ({ isPending: true }) }));

vi.mock("../copy-details/clipboard", () => ({
  canCopy: () => true,
  copyText: async (text: string) => copied.push(text) > 0,
}));

const JOB_WORK = workOf(scheduled("c1", "17:15"), "Kevin Brooks", "+15125550101");
const { job } = JOB_WORK;
const WORKING_OWNER = [...TECH, "job.view_all", "job.assign"] as const;

async function openJob(work: JobWork = JOB_WORK) {
  fakeRoutes({ getJobWork: () => good(work) });
  return open(() => jsx(JobScreen, { businessId: A, jobId: job.id }));
}

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: [...WORKING_OWNER] };
  closes.waits = false;
  copied.length = 0;
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

// Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B803, B804)
describe("On my way is a help, not a must", () => {
  it("Given an accepted job, when Close the job is pressed, then the close page opens for it", async () => {
    const page = await openJob();

    await page.press("Close the job");

    expect(seen.router.push.mock.calls).toEqual([
      [{ pathname: "/close/[jobId]", params: { jobId: job.id, businessId: A, mode: "done" } }],
    ]);
  });

  it("Given a customer who gets an email, then the accepted job says so over On my way; else, or once on the way, nothing", async () => {
    const HINT = "On my way emails the customer that you're coming.";
    const said: boolean[] = [];
    for (const work of [
      { ...JOB_WORK, willTellCustomer: true },
      { ...JOB_WORK, willTellCustomer: false },
      JOB_WORK,
      { ...JOB_WORK, willTellCustomer: true, job: { ...job, status: "on_the_way" as const } },
    ]) {
      const page = await openJob(work);
      said.push(page.words().includes(HINT));
      await leave();
    }

    expect(said).toEqual([true, false, false, false]);
  });
});

describe("the tech's job page", () => {
  it("Given a person who may assign has the job, then the tech's job page has Change tech, which opens the sheet", async () => {
    const page = await openJob();

    await page.press("Change tech");

    expect(seen.router.push.mock.calls).toEqual([
      [
        {
          pathname: "/who-takes-it/[jobId]",
          params: { jobId: job.id, businessId: A, change: "yes" },
        },
      ],
    ]);
  });

  it("Given a person who may assign has the job, then there is no Give job back: they are the office", async () => {
    const owner = await openJob();
    const ownerCan = owner.canPress("Give job back");
    await leave();
    seen.businesses = { [A]: TECH };
    const tech = await openJob();

    expect([ownerCan, tech.canPress("Give job back")]).toEqual([false, true]);
  });

  it("Given a tech who may not, or a move that waits, then there is no Change tech", async () => {
    closes.waits = true;
    const waits = await openJob();
    const whileItWaits = waits.canPress("Change tech");
    await leave();
    closes.waits = false;
    seen.businesses = { [A]: TECH };
    const tech = await openJob();

    expect([whileItWaits, tech.canPress("Change tech")]).toEqual([false, false]);
  });

  it("Given Directions, then it asks which map app for the job's address, and the page says when none opens", async () => {
    seen.openUrl.mockImplementation(async () => Promise.reject(new Error("no app")));
    const page = await openJob();
    const links = page.parts("HeadCard").flatMap(({ actions }) => actions) as {
      label: string;
      onPress(): void;
    }[];

    links.find(({ label }) => label === "Directions")?.onPress();
    await settle();
    const before = page.red().length;
    seen.actionSheet.mock.calls[0]?.[1](0);
    await settle();

    expect(seen.actionSheet.mock.calls[0]?.[0]).toMatchObject({ title: job.address });
    expect([before, page.red().length]).toEqual([0, 1]);
  });

  it("Given Copy all, then the job's type, number, time, name, phone and address are copied, one per line", async () => {
    const page = await openJob();

    await page.press("Copy all");

    const lines = copied[0]?.split("\n");
    expect(lines).toHaveLength(5);
    expect(lines?.[0]).toBe(`${JOB_WORK.jobType.name} #${job.number}`);
    expect(lines?.slice(2)).toEqual(["Kevin Brooks", expect.any(String), job.address]);
  });

  // Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 1
  it("Given a job page, then its head has the street and, under it, the city, over Directions", async () => {
    const page = await openJob();

    expect(page.parts("HeadCard")[0]?.place).toEqual(placeOf(job.address));
    expect(page.parts("HeadCard")[0]?.actions).toMatchObject([{ label: "Directions" }, {}, {}]);
  });

  it('Given a job page, then "Know before you go" comes before the business\'s name', async () => {
    fakeRoutes({
      getJobWork: () => good({ ...JOB_WORK, job: { ...job, notes: "Dog in the yard" } }),
    });
    const page = await open(() => jsx(JobScreen, { businessId: A, jobId: job.id }));

    const titles = page
      .parts("GroupCard")
      .map(({ title }) => title)
      .slice(0, 2);
    expect(titles).toEqual(["Know before you go", undefined]);
    expect(page.parts("ListRow")[0]?.title).toBe("Bright Home Services");
  });
});
