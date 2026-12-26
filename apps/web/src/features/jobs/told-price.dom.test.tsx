// Spec: agent-os/specs/2026-12-26-2030-told-and-closed-price (B795), Web. The whole page with its
// hooks in happy-dom; the API and the signed in person are fakes (test/jobs-page.fake.tsx).
import type { CorrectionPreview, JobDetail } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  DANI,
  detailsOf,
  doneJob,
  moneyPreview,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  section,
  setUp,
  sharePreview,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const now = (amountCents: number, tax: Partial<CorrectionPreview["now"]> = {}) => ({
  now: { ...moneyPreview().now, amountCents, ...tax },
});

/** Money of a job closed at $220, for a person with these actions besides an owner's. */
async function moneyOf(
  detail: Partial<JobDetail>,
  preview: Partial<CorrectionPreview> = now(22_000),
  actions = ["job.change_amount_after_close"],
) {
  auth.businesses = { [A]: [...OWNER, ...actions] };
  const row = doneJob({
    customerName: "Sarah Miller",
    techId: DANI,
    techName: "Dani",
    amountCents: 22_000,
  });
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], detail);
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview(preview) });
  await openFresh(<JobsPage />);
  await press(openButton(rowOf("Sarah Miller")));
  return words(section("Money"));
}

beforeEach(async () => {
  setUp();
  api.answers.previewJobPercent = sharePreview;
  api.answers.getJobClosePhoto = () => ok({ photo: null });
  await open(<p />);
});
afterEach(tearDown);

describe("the job's panel: the price told and the closing price", () => {
  it('Given a job told $150 and closed at $220, then Money shows "Told $150, closed at $220", also for a person who can\'t correct it', async () => {
    const owner = await moneyOf({ quotedPriceCents: 15_000 });
    const other = await moneyOf({ quotedPriceCents: 15_000 }, undefined, []);

    expect(owner).toContain("Told $150, closed at $220");
    expect(other).toContain("Told $150, closed at $220");
    expect(owner + other).not.toContain("before tax");
  });

  it("Given a tax, then the line has the prices before tax and says so", async () => {
    const tax = { taxBasisPoints: 1_000, taxCents: 2_200 };
    const detail = { quotedPriceCents: 15_000, taxBasisPoints: 1_000 };
    const owner = await moneyOf(detail, now(22_000, tax));
    const other = await moneyOf(detail, undefined, []);

    for (const text of [owner, other]) {
      expect(text).toContain("$242.00");
      expect(text).toContain("Told $150, closed at $220, before tax");
    }
  });

  it("Given no told price or the same one, then there is no such line", async () => {
    const none = await moneyOf({ quotedPriceCents: null });
    const same = await moneyOf({ quotedPriceCents: 22_000 });

    expect(none).toContain("$220.00");
    expect(none + same).not.toContain("Told");
  });

  it("Given a corrected amount, then the line has the corrected amount", async () => {
    const text = await moneyOf({ quotedPriceCents: 15_000 }, now(18_000));

    expect(text).toContain("Told $150, closed at $180");
  });
});
