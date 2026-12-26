// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits (B692), "Web: the job panel": the part "Emails" of
// a done job says that its receipt or review request waits, or that the receipt failed. The whole page with
// its hooks in happy-dom; the API and the signed in person are fakes (test/jobs-page.fake.tsx).
import type { JobDetail } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  badgeIn,
  detailsOf,
  dialog,
  doneJob,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  section,
  sections,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

/** One minute past UTC midnight: still the evening of Dec 22 in the US. */
const UNTIL = "2026-12-23T00:01:00.000Z";
const FAILED_AT = "2026-12-22T16:00:05.000Z";
const RECEIPT_WAITS = "The receipt email is waiting";
const REVIEW_WAITS = "The review request is waiting";
const RECEIPT_FAILED = "The receipt email didn't go out";
const ONE_LINE = "The email limit is reached. It goes out by itself after 6:01 PM on Dec 22.";
const BOTH_LINE = "The email limit is reached. They go out by themselves after 6:01 PM on Dec 22.";

/** Opens a done job's panel with these marks; the business is in Texas unless `timeZone` says else. */
async function openDone(marks: Partial<JobDetail>, timeZone?: string) {
  const row = doneJob();
  api.table = () => page([row], timeZone ? { timeZone } : {});
  // The page reads the business's zone with its day.
  if (timeZone) {
    api.answers.getCalendar = ({ query }) =>
      ok({ timeZone, from: query?.from, days: 1, techs: [], jobs: [] });
  }
  api.answers.getJobDetail = detailsOf([row], marks);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf("James Carter")));
}

const emails = () => section("Emails");
/** The part's badges, from the top: their words and the tone of their dot. */
const badges = () =>
  [...(emails()?.querySelectorAll('[aria-hidden="true"][class*="-status-"]') ?? [])].map((dot) => {
    // badgeIn looks inside its scope: the badge around this dot.
    const { words: says, tone } = badgeIn(dot.parentElement);
    return [says, tone];
  });
/** All the part says under its title and badges. */
const rest = () =>
  badges()
    .reduce((text, [says = ""]) => text.replace(says, ""), words(emails()).replace("Emails", ""))
    .trim();

beforeEach(async () => {
  setUp();
  await open(<p />);
});
afterEach(tearDown);

describe("the emails of a done job (B692)", () => {
  it('Given a waiting receipt, then the part "Emails" says "The receipt email is waiting" and "The email limit is reached. It goes out by itself after {time} on {day}." in the business\'s zone', async () => {
    await openDone({ receiptWaitsUntil: UNTIL }, "America/New_York");

    expect(badges()).toEqual([[RECEIPT_WAITS, "warning"]]);
    expect(rest()).toBe(
      "The email limit is reached. It goes out by itself after 7:01 PM on Dec 22.",
    );
  });

  it("Given a business in Texas and a wait until 00:01 UTC, then the line says 6:01 PM of the day before that UTC day", async () => {
    await openDone({ receiptWaitsUntil: UNTIL }, "America/Chicago");

    expect(rest()).toBe(ONE_LINE);
  });

  it('Given a waiting review request, then it says "The review request is waiting" with the same line', async () => {
    await openDone({ reviewRequestWaitsUntil: UNTIL });

    expect(badges()).toEqual([[REVIEW_WAITS, "warning"]]);
    expect(rest()).toBe(ONE_LINE);
  });

  it('Given both wait, then both badges show with one line, "They go out by themselves after {time} on {day}."', async () => {
    await openDone({ receiptWaitsUntil: UNTIL, reviewRequestWaitsUntil: UNTIL });

    expect(badges()).toEqual([
      [RECEIPT_WAITS, "warning"],
      [REVIEW_WAITS, "warning"],
    ]);
    expect(rest()).toBe(BOTH_LINE);

    // shape.md: should the two times differ, the later one shows, whichever it is.
    const earlier = "2026-12-22T23:01:00.000Z";
    await openDone({ receiptWaitsUntil: earlier, reviewRequestWaitsUntil: UNTIL });
    expect(rest()).toBe(BOTH_LINE);
    await openDone({ receiptWaitsUntil: UNTIL, reviewRequestWaitsUntil: earlier });
    expect(rest()).toBe(BOTH_LINE);
  });

  it('Given a failed receipt, then it says "The receipt email didn\'t go out" with no line; with a waiting review request, its badge and line too', async () => {
    await openDone({ receiptFailedAt: FAILED_AT });
    const alone = { badges: badges(), rest: rest() };

    await openDone({ receiptFailedAt: FAILED_AT, reviewRequestWaitsUntil: UNTIL });

    expect(alone).toEqual({ badges: [[RECEIPT_FAILED, "danger"]], rest: "" });
    expect(badges()).toEqual([
      [RECEIPT_FAILED, "danger"],
      [REVIEW_WAITS, "warning"],
    ]);
    expect(rest()).toBe(ONE_LINE);
  });

  it('Given none of the three, or fields that are missing, then there is no "Emails" part', async () => {
    const none = { receiptWaitsUntil: null, receiptFailedAt: null, reviewRequestWaitsUntil: null };

    for (const marks of [none, {}]) {
      await openDone(marks);
      expect(sections()).toContain("Details");
      expect(sections()).not.toContain("Emails");
      expect(words(dialog())).not.toMatch(/is waiting|didn't go out|email limit/);
    }

    // The control: with one of them the part is there.
    await openDone({ ...none, receiptWaitsUntil: UNTIL });
    expect(sections()).toContain("Emails");
  });

  it("Given the part shows, then it has no button", async () => {
    await openDone({ receiptFailedAt: FAILED_AT, reviewRequestWaitsUntil: UNTIL });

    expect(emails()).toBeDefined();
    expect(emails()?.querySelectorAll('button, a, [role="button"]')).toHaveLength(0);
  });
});
