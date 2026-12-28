// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "The card on a job" (B485): its place on the tech's job
// page. What the card says is in features/estimates/estimate-card.test.ts.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, seen, start } from "../../../test/screen.fake";
import { A, scheduled, TECH, workOf } from "../../../test/today.fake";
import { JobScreen } from "./screens/JobScreen";

const work = workOf(scheduled("c1", "17:15"), "Sarah Miller");
const held = vi.hoisted(() => ({ work: null as unknown }));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../next-time-note", () => ({ NextTimeCard: "NextTimeCard" }));
vi.mock("./canceled", () => ({ askCanceled: () => null }));
vi.mock("./hooks/use-business-name", () => ({ useBusinessName: () => null }));
vi.mock("./hooks/use-close-outbox", () => ({ useCloseOutbox: () => null }));
vi.mock("./hooks/use-canceled-job", () => ({ useCanceledJob: () => ({ isPending: true }) }));
vi.mock("./components/LocationViews", () => ({
  LocationDenied: "LocationDenied",
  LocationExplainer: "LocationExplainer",
}));
vi.mock("./components/JobDetails", () => ({ JobDetails: "JobDetails" }));
vi.mock("./components/JobWhere", () => ({ JobWhere: "JobWhere" }));
vi.mock("./hooks/use-job-work", () => ({
  useJobWork: () => ({
    work: { data: held.work, isPending: false, refetch: () => undefined },
    pending: null,
    errorCode: null,
    moveTo: () => undefined,
    moving: false,
    moved: null,
    location: { view: null },
  }),
}));

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: TECH };
  held.work = work;
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given the tech's job page, then the Estimate card is after what to know, for this job and its status, and the job's buttons work", async () => {
  const ids = { businessId: A, jobId: work.job.id };

  const page = await open(() => jsx(JobScreen, ids));
  const order = page
    .all()
    .map((one) => one.type)
    .filter((type) => ["JobDetails", "EstimateCard", "JobWhere"].includes(type));

  expect(order).toEqual(["JobWhere", "JobDetails", "EstimateCard"]);
  expect(page.all().find((one) => one.type === "EstimateCard")?.props).toMatchObject({
    ...ids,
    status: "accepted",
  });
  expect(page.canPress("On my way")).toBe(true);
});

// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866)
it("Given a note from the last visit, then its card is right above what to know", async () => {
  const nextTimeNote = {
    id: "0193b6a0-7c00-7000-8000-0000000000d1",
    text: "Side gate sticks, lift it.",
    at: "2026-12-14T03:00:00.000Z",
    byName: "Mike",
    isMine: true,
  };
  held.work = { ...work, nextTimeNote };

  const page = await open(() => jsx(JobScreen, { businessId: A, jobId: work.job.id }));
  const parts = page.all().map((one) => one.type);

  expect(parts.indexOf("NextTimeCard")).toBe(parts.indexOf("JobDetails") - 1);
  expect(page.parts("NextTimeCard")[0]).toMatchObject({ businessId: A, note: nextTimeNote });
});
