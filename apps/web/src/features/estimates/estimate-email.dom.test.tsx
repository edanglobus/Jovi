// Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed (B532), "Words and screens".
// The page on a test router with the real AuthGate; markup assumed in test/estimate-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  bannerOf,
  button,
  EMAIL,
  estimate,
  FAILED_AT,
  failed,
  named,
  news,
  offlineFailure,
  open,
  press,
  readAgain,
  reads,
  sentTo,
  server,
  setUp,
  shown,
  tearDown,
  type,
  values,
  words,
  writes,
} from "../../../test/estimate-page.fake";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

beforeEach(setUp);
afterEach(tearDown);

const NEW_EMAIL = "sarah.muller@example.com";
const FAILED = /email (didn.t|did not) go out/i;
const CHANGED = /customer.s email changed/i;
const marks = [
  ["failed", { emailFailedAt: FAILED_AT }, FAILED, CHANGED],
  ["changed", { emailChanged: true }, CHANGED, FAILED],
] as const;
const inBanner = (text: RegExp, name: string) => {
  const banner = bannerOf(text);
  return banner ? named(banner, name) : undefined;
};
const keys = () => sentTo("resendEstimate").map((one) => one.idempotencyKey);
/** A sent estimate with a mark, on the open page. */
async function openMarked(parts: Parameters<typeof estimate>[0] = { emailFailedAt: FAILED_AT }) {
  const marked = estimate({ status: "sent", ...parts });
  server.estimates = [marked];
  server.sent = [];
  server.answers = {};
  await open(EstimatePage);
  return marked;
}

describe("the banner of a failed or outdated email", () => {
  it.each(marks)(
    "Given each mark on the web's estimate page (%s), when it shows, then it says which, and Resend sends once and the banner goes",
    async (_name, mark, says, other) => {
      const marked = await openMarked(mark);
      expect(bannerOf(says)).toBeDefined();
      expect(bannerOf(other)).toBeUndefined();

      await press(inBanner(says, "Resend"));

      expect(sentTo("resendEstimate")).toMatchObject([
        { params: { estimateId: marked.id }, body: { businessId: A } },
      ]);
      expect(keys()[0]).toBeTruthy();
      expect(bannerOf(says)).toBeUndefined();
      expect(button("Resend")).toBeUndefined();
      expect(news()).toMatch(/emailing it again/i);
      expect(news()).toContain(EMAIL);
    },
  );

  it("Given both marks, when the page shows, then only the failed one does; a changed one says the old link doesn't work", async () => {
    await openMarked({ emailFailedAt: FAILED_AT, emailChanged: true });
    const both = [bannerOf(FAILED), bannerOf(CHANGED)].map((one) => one !== undefined);

    await openMarked({ emailChanged: true });

    expect(both).toEqual([true, false]);
    expect(words(bannerOf(CHANGED))).toMatch(/link we sent doesn.t work anymore/i);
  });

  it.each(marks)(
    "Given a mark on the version before a draft (%s), when the page shows the draft, then the banner names version 1, and Resend sends version 1 once and the banner goes",
    async (_name, mark, says) => {
      const first = estimate({ status: "sent", ...mark });
      server.estimates = [first, estimate({ version: 2, previousVersionId: first.id })];
      await open(EstimatePage);
      expect(button("Save draft")).toBeDefined();
      expect(words(bannerOf(says))).toMatch(/version 1/i);

      await press(inBanner(says, "Resend"));

      expect(sentTo("resendEstimate").map((one) => one.params)).toEqual([{ estimateId: first.id }]);
      expect(bannerOf(says)).toBeUndefined();
      expect(button("Save draft")).toBeDefined();
    },
  );

  it.each([
    [200, undefined, /emailing it again/i],
    [409, () => failed(409, "already_decided"), /already marked the customer.s answer/i],
  ])(
    "Given text typed over a draft, when version 1 is resent and it answers %i, then the text stays",
    async (_status, answer, says) => {
      const first = estimate({ status: "sent", emailFailedAt: FAILED_AT });
      server.estimates = [first, estimate({ version: 2, previousVersionId: first.id })];
      await open(EstimatePage);
      await type("text", "Rekey three cylinders");
      await type("note", "Call before you come.");
      if (answer) server.answers.resendEstimate = answer;

      await press(inBanner(FAILED, "Resend"));

      expect(sentTo("resendEstimate")).toHaveLength(1);
      expect(news()).toMatch(says);
      expect(values("text")[0]).toBe("Rekey three cylinders");
      expect(values("note")).toEqual(["Call before you come."]);
      expect(writes()).toHaveLength(1);
    },
  );

  it("Given a resend that failed too, when it answers with the mark again, then the banner stays and nothing says it is on its way", async () => {
    const marked = await openMarked();
    const failedAgain = { ...marked, emailFailedAt: "2026-12-22T20:10:00.000Z" };
    server.answers.resendEstimate = () => {
      server.estimates = [failedAgain];
      return { ok: true, value: { estimate: failedAgain } };
    };

    await press(inBanner(FAILED, "Resend"));

    expect(sentTo("resendEstimate")).toHaveLength(1);
    expect(inBanner(FAILED, "Resend")).toBeDefined();
    expect(news()).not.toMatch(/emailing it again/i);
  });

  it("Given a resend whose answer got lost, when it is pressed again, then the same Idempotency-Key goes out; for another address it is a new one", async () => {
    await openMarked();
    server.answers.resendEstimate = offlineFailure;
    await press(inBanner(FAILED, "Resend"));
    await press(inBanner(FAILED, "Resend"));
    server.email = NEW_EMAIL;
    await readAgain();

    await press(inBanner(FAILED, "Resend"));

    const [first, again, next, ...more] = keys();
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(next).toBeTruthy();
    expect(next).not.toBe(first);
    expect(more).toEqual([]);
  });
});

// B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
describe("the banner of an email that waits", () => {
  const WAITING = /the email is waiting/i;
  /** 6:01 PM on Dec 22 in Chicago. */
  const emailWaitsUntil = "2026-12-23T00:01:00.000Z";

  it('Given a waiting estimate, when its page shows, then a warning banner says "The email is waiting" with the day and time in the business\'s zone, and has no Resend', async () => {
    await openMarked({ emailFailedAt: null, emailWaitsUntil });

    const says = words(bannerOf(WAITING));

    expect(says).toMatch(/today.s email limit is reached/i);
    expect(says).toMatch(/6:01 PM.*Dec(ember)? 22/);
    expect(button("Resend")).toBeUndefined();
    expect([bannerOf(FAILED), bannerOf(CHANGED)]).toEqual([undefined, undefined]);
  });

  it("Given a draft over a version whose email waits, when the page shows, then the banner names that version", async () => {
    const first = estimate({ status: "sent", emailWaitsUntil });
    server.estimates = [first, estimate({ version: 2, previousVersionId: first.id })];

    await open(EstimatePage);

    expect(button("Save draft")).toBeDefined();
    expect(words(bannerOf(WAITING))).toMatch(/version 1: the email is waiting/i);
  });

  it("Given a failed estimate, when Resend is pressed and the answer has `emailWaitsUntil`, then the waiting banner takes the failed one's place and no line says it was emailed", async () => {
    const marked = await openMarked();
    const waiting = { ...marked, emailFailedAt: null, emailWaitsUntil };
    server.answers.resendEstimate = () => {
      server.estimates = [waiting];
      return { ok: true, value: { estimate: waiting } };
    };

    await press(inBanner(FAILED, "Resend"));

    expect(bannerOf(WAITING)).toBeDefined();
    expect(bannerOf(FAILED)).toBeUndefined();
    expect(news()).not.toMatch(/emailing it again/i);
  });
});

describe("no resend", () => {
  it("Given no saved email, a decided estimate or a closed job, when the page shows, then there is no Resend", async () => {
    server.email = null;
    await openMarked({ emailChanged: true });
    const noEmail = { banner: bannerOf(CHANGED) !== undefined, resend: button("Resend") };
    expect(shown()).toMatch(/no email. Add one to send the estimate/i);
    server.email = EMAIL;
    // The marks are from a read before it ended.
    for (const status of ["approved", "declined", "expired"] as const) {
      await openMarked({ status, emailFailedAt: FAILED_AT });
      expect([status, button("Resend")]).toEqual([status, undefined]);
    }
    server.jobStatus = "done";
    await openMarked();
    expect(button("Resend")).toBeUndefined();

    // An open one does have it, so the pages above are not just empty.
    server.jobStatus = "accepted";
    await openMarked();

    expect(noEmail).toEqual({ banner: true, resend: undefined });
    expect(button("Resend")).toBeDefined();
  });

  it.each([
    [409, "job_closed", /job is closed/i],
    [409, "estimate_replaced", /newer version/i],
    [409, "already_decided", /already marked the customer.s answer/i],
    [409, "estimate_expired", /expired|(not|no longer|isn.t) valid/i],
    [422, "no_customer_email", /no email. Add one to send the estimate/i],
  ])(
    "Given a refused resend (%i %s), when it answers, then the page says why and reads again",
    async (status, code, why) => {
      await openMarked();
      const said = why.test(shown());
      const before = reads();
      server.answers.resendEstimate = () => failed(status, code);

      await press(inBanner(FAILED, "Resend"));

      expect(said).toBe(false);
      expect(sentTo("resendEstimate")).toHaveLength(1);
      expect(shown()).toMatch(why);
      expect(reads()).toBeGreaterThan(before);
      expect(news()).not.toMatch(/emailing it again/i);
    },
  );

  it.each([
    [422, "no_business_address", /address/i],
    [429, "rate_limited", /too many tries.*try again later/i],
  ])(
    "Given a refused resend that changes nothing (%i %s), when it answers, then the page says why and Resend is still there",
    async (status, code, why) => {
      await openMarked();
      server.answers.resendEstimate = () => failed(status, code);

      await press(inBanner(FAILED, "Resend"));

      expect(sentTo("resendEstimate")).toHaveLength(1);
      expect(news()).toMatch(why);
      expect(inBanner(FAILED, "Resend")).toBeDefined();
    },
  );
});
