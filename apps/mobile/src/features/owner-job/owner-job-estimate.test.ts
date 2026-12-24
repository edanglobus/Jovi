// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "The card on a job" (B485): its place on Owner job.
// What the card says is in features/estimates/estimate-card.test.ts.
import type { JobDetail } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, seen, start } from "../../../test/screen.fake";
import { OwnerJobScreen } from "./screens/OwnerJobScreen";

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
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("./components/TechShareSheet", () => ({ TechShareSheet: "TechShareSheet" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const job: JobDetail = {
  id: JOB,
  number: 1042,
  businessId: A,
  status: "arrived",
  urgent: false,
  scheduledAt: "2026-12-22T23:15:00.000Z",
  createdAt: "2026-12-22T14:00:00.000Z",
  leadSource: null,
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  durationMinutes: 60,
  jobType: {
    name: "Lock change",
    icon: "lock",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 60,
  },
  techId: null,
  techName: null,
  quotedPriceCents: null,
  jobPercent: null,
  customer: null,
  customFieldList: [],
  timeline: [],
  openOffers: [],
  declinedTechIds: [],
  givenBack: null,
};
const answers: Record<string, unknown> = {
  getMonthInsights: { timeZone: "America/Chicago" },
  getJobDetail: { job },
  previewJobPercent: { preview: { followPercent: 40 } },
};

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  seen.businesses = { [A]: ["job.view_all", "job.close", "customer.view"] };
  seen.api = (id) => ({ ok: true, value: answers[id] });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given Owner job, then the Estimate card is after its rows, for this job and its status", async () => {
  const page = await open(() => jsx(OwnerJobScreen, { businessId: A, jobId: JOB }));

  const parts = page.parts();
  const card = parts.findIndex((one) => one.type === "EstimateCard");
  const techShare = parts.findIndex((one) => one.kids.includes("Tech share"));

  expect(page.words()).toContain("Lock change");
  expect(parts[card]?.props).toMatchObject({ businessId: A, jobId: JOB, status: "arrived" });
  expect(techShare).toBeGreaterThan(-1);
  expect(card).toBeGreaterThan(techShare);
});
