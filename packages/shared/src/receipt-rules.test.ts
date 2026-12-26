// Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt (acceptance "Web and phone"), B717.
import { describe, expect, it } from "vitest";
import { receiptProblem, receiptView } from "./receipt-rules";

const NOW = new Date("2026-12-26T12:00:00.000Z");
const OWNER = ["job.close", "job.change_amount_after_close"];
const receipt = { to: "maria@example.com", invoiced: false, askedAt: null, sentAt: null };
const ASKED = "2026-12-26T11:59:00.000Z";
const done = { status: "done" as const, receipt };
const view = (job: Parameters<typeof receiptView>[0], actions = OWNER) =>
  receiptView(job, actions, NOW);

describe("receiptView", () => {
  it("Given a done job, then its receipt can be sent, also with no saved email", () => {
    const withEmail = view(done);
    const without = view({ ...done, receipt: { ...receipt, to: null } });

    expect(withEmail).toEqual({ state: "never", to: "maria@example.com", canSend: true });
    expect(without).toEqual({ state: "never", to: null, canSend: true });
  });

  it("Given an emailed invoice, a job not done, no receipt on the answer or a person without the key, then there is none", () => {
    const none = [
      view({ ...done, receipt: { ...receipt, invoiced: true } }),
      view({ ...done, status: "arrived" }),
      view({ status: "done", receipt: null }),
      view({ status: "done" }),
      view(done, ["job.close"]),
    ];

    expect(none).toEqual([null, null, null, null, null]);
  });

  it("Given it is on its way or waits, then it can't be sent again; given it was sent or failed, then it can", () => {
    const asked = { ...receipt, askedAt: ASKED };

    const seen = [
      view({ ...done, receipt: asked }),
      view({ ...done, receipt: asked, receiptWaitsUntil: "2026-12-27T00:01:00.000Z" }),
      view({ ...done, receipt: asked, receiptFailedAt: ASKED }),
      view({ ...done, receipt: { ...asked, sentAt: ASKED } }),
    ];

    expect(seen).toMatchObject([
      { state: "onItsWay", canSend: false },
      { state: "waits", until: "2026-12-27T00:01:00.000Z", canSend: false },
      { state: "failed", canSend: true },
      { state: "sent", at: ASKED, canSend: true },
    ]);
  });

  it("Given an ask with no outcome for a day, then it can be sent again", () => {
    const old = { ...receipt, askedAt: "2026-12-25T11:59:00.000Z" };

    expect(view({ ...done, receipt: old })).toMatchObject({ state: "never", canSend: true });
  });
});

describe("receiptProblem", () => {
  it("Given a refused send, then its code says which words to show", () => {
    const said = [
      "no_customer_email",
      "no_business_address",
      "rate_limited",
      "job_invoiced",
      "illegal_status_change",
      "not_found",
      "permission_denied",
      "internal",
      null,
    ].map(receiptProblem);

    expect(said).toEqual([
      "noEmail",
      "noAddress",
      "limited",
      ...["changed", "changed", "changed", "changed"],
      ...["failed", "failed"],
    ]);
  });
});
