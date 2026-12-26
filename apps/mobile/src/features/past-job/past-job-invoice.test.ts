// Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563), "The card on a job": a done job's page has it.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, start } from "../../../test/screen.fake";
import { PastJobScreen } from "./screens/PastJobScreen";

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
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const job = {
  id: JOB,
  number: 1042,
  businessId: A,
  status: "done",
  jobType: { name: "Lock change" },
  customer: null,
  timeline: [],
};

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  fakeRoutes({
    getJobDetail: () => good({ job }),
    getMonthInsights: () => good({ timeZone: "America/Chicago" }),
    getJobClosePhoto: () => good({ photo: null }),
    getJobMoney: () => good({ money: null }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given a done job, when Past job opens, then it has one Invoice card, for this job", async () => {
  const page = await open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));

  expect(page.parts("InvoiceCard")).toEqual([
    { businessId: A, job: expect.objectContaining({ id: JOB, status: "done" }) },
  ]);
});
