// Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt (B717), "Web and phone": the part "Receipt" of a done
// job, with Send receipt. The whole page with its hooks in happy-dom (test/jobs-page.fake.tsx).
import type { JobDetail, Receipt } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  badgeIn,
  detailsOf,
  doneJob,
  failed,
  inDialog,
  job,
  later,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  section,
  sections,
  sentTo,
  settle,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const TO = "james@example.com";
/** 9:05 AM in Chicago on Dec 22. */
const AT = "2026-12-22T15:05:00.000Z";
/** Five minutes before the page's now. */
const JUST_NOW = "2026-12-22T20:05:00.000Z";
const receipt = (parts: Partial<Receipt> = {}): Receipt => ({
  to: TO,
  invoiced: false,
  askedAt: null,
  sentAt: null,
  ...parts,
});

async function openJob(parts: Partial<JobDetail>, row = doneJob()) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName as string)));
  return row;
}

const part = () => section("Receipt");
const sends = () => sentTo("sendReceipt").map(({ input }) => input);
const field = () => part()?.querySelector<HTMLInputElement>("input");
const problem = () => words(part()?.querySelector('[role="alert"]'));

async function typeEmail(text: string) {
  const input = field();
  if (!input) throw new Error("No email field");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: [...OWNER, "job.close", "job.change_amount_after_close"] };
  await open(<p />);
});
afterEach(tearDown);

describe("Send receipt on a done job (B717)", () => {
  it("Given a done job with a saved email, then Send receipt shows with the address; pressing it twice sends once, and then it says it is on its way with no button", async () => {
    const row = await openJob({ receipt: receipt() });
    const before = words(part());
    const answer = later();
    api.answers.sendReceipt = () => answer.promise;

    await press(inDialog("Send receipt"));
    await press(inDialog("Send receipt"));
    const asked = receipt({ askedAt: JUST_NOW });
    api.answers.getJobDetail = detailsOf([row], { receipt: asked });
    answer.answer(ok({ receipt: asked }));
    await settle();

    expect(before).toContain(`Goes to ${TO} when you send it.`);
    expect(sends()).toEqual([
      expect.objectContaining({
        params: { jobId: row.id },
        body: { businessId: A },
        idempotencyKey: expect.any(String),
      }),
    ]);
    expect(badgeIn(part())).toMatchObject({ words: "On its way", tone: "info" });
    expect(part()?.querySelectorAll("button")).toHaveLength(0);
  });

  it("Given no saved email, then a field asks for it, a wrong address is refused before a call, and a right one is sent", async () => {
    await openJob({ receipt: receipt({ to: null }) });
    api.answers.sendReceipt = () => ok({ receipt: receipt({ to: "new@example.com" }) });

    await typeEmail("new@");
    await press(inDialog("Send receipt"));
    const refused = { sent: sends().length, says: words(part()) };
    await typeEmail(" New@example.com ");
    await press(inDialog("Send receipt"));

    expect(refused.sent).toBe(0);
    expect(refused.says).toContain("Enter a valid email, like name@example.com.");
    expect(sends().map(({ body }) => body)).toEqual([
      { businessId: A, customerEmail: "new@example.com" },
    ]);
  });

  it("Given a sent receipt, then it says when, with Send again", async () => {
    await openJob({ receipt: receipt({ askedAt: AT, sentAt: AT }) });

    expect(badgeIn(part())).toMatchObject({ words: "Sent Dec 22, 9:05 AM", tone: "success" });
    expect(words(part())).toContain(`To ${TO}`);
    expect(inDialog("Send again")).toBeDefined();
  });

  it("Given it waits, then there is no button; given it failed, then it says so, with Send again; the part Emails doesn't say it a second time", async () => {
    const asked = receipt({ askedAt: AT });
    await openJob({ receipt: asked, receiptWaitsUntil: "2026-12-23T00:01:00.000Z" });
    const waits = { says: words(part()), buttons: part()?.querySelectorAll("button").length };
    const waitsParts = sections();

    await openJob({ receipt: asked, receiptFailedAt: AT });

    expect(waits.says).toContain("The receipt email is waiting");
    expect(waits.says).toContain("It goes out by itself after 6:01 PM on Dec 22.");
    expect(waits.buttons).toBe(0);
    expect(words(part())).toContain("The receipt email didn't go out");
    expect(inDialog("Send again")).toBeDefined();
    expect([...waitsParts, ...sections()]).not.toContain("Emails");
  });

  it("Given an emailed invoice, a job not done, or a person without the key, then there is no Receipt part", async () => {
    await openJob({ receipt: receipt({ invoiced: true }) });
    const invoiced = sections();
    await openJob({ receipt: null }, job());
    const notDone = sections();
    auth.businesses = { [A]: [...OWNER, "job.close"] };
    await openJob({ receipt: receipt() });

    for (const seen of [invoiced, notDone, sections()]) {
      expect(seen).toContain("Details");
      expect(seen).not.toContain("Receipt");
    }
  });

  it.each([
    ["no_customer_email", "This customer has no email any more. Add one to send the receipt."],
    ["no_business_address", "Add your business address in Settings, then send it."],
    ["rate_limited", "Too many receipts in a short time. Try again later."],
    ["job_invoiced", "This receipt can't be sent now. This is the job as it is."],
    ["internal", "That didn't go through. Try again."],
  ])(
    "Given a send refused with %s, then the words say why and the button works again",
    async (code, says) => {
      await openJob({ receipt: receipt() });
      api.answers.sendReceipt = () => failed(code);

      await press(inDialog("Send receipt"));
      const said = problem();
      await press(inDialog("Send receipt"));

      expect(said).toBe(says);
      const keys = sends().map((one) => one.idempotencyKey);
      expect(keys).toHaveLength(2);
      // The same wish again keeps its key, so it can't go out twice.
      expect(new Set(keys).size).toBe(1);
    },
  );
});
