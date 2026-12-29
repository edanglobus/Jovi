// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "The card on a job" (B485). Where it sits on the two
// job pages is in tech-job/job-estimate.test.ts and owner-job/owner-job-estimate.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backToFront, leave, seen, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  estimate,
  FAILED_AT,
  fakeApi,
  JOB,
  NOW,
  OWNER,
  offline,
  openCard,
  openEstimate,
  pickWay,
  refused,
  TECH,
  twoVersions,
  type,
} from "./fake-estimates";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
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
vi.mock("expo-crypto", async () => (await import("./fake-estimates")).crypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

const ROUTE = { pathname: "/estimate/[jobId]", params: { jobId: JOB, businessId: A } };
let api: Api;

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the Estimate card on a job", () => {
  it('Given an open job with no estimate, when its page opens, then the Estimate card says "Create estimate" and opens the estimate page', async () => {
    const card = await openCard();

    await card.press("Create estimate");

    // "Create estimate" says it all: no title over it.
    expect(card.words()).toEqual(["Create estimate"]);
    expect(seen.router.push.mock.calls).toEqual([[ROUTE]]);
    expect(api.writes()).toEqual([]);
  });

  it.each([
    ["draft", "Draft"],
    ["sent", "Sent"],
    ["approved", "Approved"],
    ["declined", "Declined"],
    ["expired", "Expired"],
  ] as const)(
    "Given an open job with a %s estimate, when its page opens, then the card shows E-1007, that status and the API's total",
    async (status, word) => {
      // Not what its lines add up to: the total is the API's.
      api.world.estimates = [estimate({ status, totalCents: 47_000 })];

      const card = await openCard();
      await card.press("E-1007");

      for (const words of ["E-1007", word, "$470.00"]) expect(card.words()).toContain(words);
      expect(seen.router.push.mock.calls).toEqual([[ROUTE]]);
    },
  );

  it.each([
    ["email failed", { emailFailedAt: FAILED_AT }, "The email didn't go out"],
    ["customer's email changed", { emailChanged: true }, "Customer's email changed"],
    // B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
    ["email waits", { emailWaitsUntil: "2026-12-23T00:01:00.000Z" }, "The email is waiting"],
  ])(
    "Given a sent estimate whose %s, when the card shows, then it says so",
    async (_, mark, line) => {
      api.world.estimates = [estimate({ status: "sent", ...mark })];
      const itself = await openCard();
      await leave();

      api.world.estimates = twoVersions({ status: "sent", ...mark });
      const underDraft = await openCard();

      expect(itself.text()).toContain(line);
      expect(underDraft.text()).toContain(line);
    },
  );

  it("Given a version 2 draft whose version 1 was approved, when the card shows, then it shows version 1's total and Approved", async () => {
    api.world.estimates = twoVersions(
      { status: "approved" },
      { lines: [{ text: "More work", quantity: 1, unitCents: 90_000 }], taxBasisPoints: 0 },
    );

    const card = await openCard();

    expect(card.words()).toEqual(expect.arrayContaining(["Approved", "$469.81"]));
    expect(card.text()).not.toMatch(/Draft|\$900\.00/);
  });

  it("Given a done or canceled job with no estimate, or a 403, when the page shows, then there is no card", async () => {
    const done = await openCard("done");
    const canceled = await openCard("canceled");
    await leave();
    api.routes.getJobEstimate = () => refused(403, "permission_denied");
    const denied = await openCard();

    expect([done.words(), canceled.words(), denied.words()]).toEqual([[], [], []]);
    expect(api.reads()).toBeGreaterThan(0);
  });

  it("Given a done job with an approved estimate, when the page shows, then the card is there", async () => {
    api.world.estimates = [estimate({ status: "approved" })];

    const card = await openCard("done");

    expect(card.words()).toEqual(expect.arrayContaining(["E-1007", "Approved"]));
  });

  it("Given a person without `job.close` in the business, when they open a job, then nothing about an estimate is asked for and there is no card", async () => {
    seen.businesses = { [A]: TECH.filter((key) => key !== "job.close") };

    const card = await openCard();

    expect(card.words()).toEqual([]);
    expect(api.calls).toEqual([]);
  });

  it.each([
    ["offline", offline],
    ["failing", () => refused(503, "database_busy")],
  ])(
    "Given the estimate can't be read (%s), when the job page shows, then the card says it couldn't load, and a press reads it again",
    async (_, answer) => {
      api.world.estimates = [estimate()];
      api.routes.getJobEstimate = answer;
      const card = await openCard();
      const failed = card.words();
      api.routes.getJobEstimate = api.real.getJobEstimate as () => unknown;

      await card.press("Couldn't load the estimate");

      expect(failed).toContain("Couldn't load the estimate");
      expect(failed).not.toContain("Create estimate");
      expect(card.words()).toContain("E-1007");
      expect(card.text()).not.toContain("Couldn't load");
      expect(seen.router.push).not.toHaveBeenCalled();
    },
  );

  it("Given an estimate was saved, sent or decided on its page, when the person goes back, then the card shows it as it is now", async () => {
    api.world.estimates = [estimate()];
    const card = await openCard();
    const shown: string[] = [];
    const page = await openEstimate();
    const back = async () => {
      await backToFront("screen");
      shown.push(card.text());
    };

    await type(page, "tax", "0");
    await page.press("Save draft");
    await back();
    await page.press("Send by email");
    await page.press("Confirm");
    await back();
    await page.press("Mark approved");
    await pickWay(page, "By phone");
    await page.press("Confirm");
    await back();

    expect(shown[0]).toMatch(/Draft/);
    expect(shown[0]).toContain("$434.00");
    expect(shown[1]).toMatch(/Sent/);
    expect(shown[2]).toMatch(/Approved/);
  });
});
