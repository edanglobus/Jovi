// Spec: agent-os/specs/2026-12-14-1620-close-job-screens (close answers, the API's split)
import type { JobClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { closedSummary, closeOutcome, savedLines } from "./close-send";

const money = {
  amountCents: 18500,
  parts: [],
  partsCents: 2500,
  paymentMethod: "cash",
  paidTo: "tech",
  techPercent: 35,
  techShareCents: 8100,
  businessShareCents: 10400,
  balanceChangeCents: -10400,
} as const;
const close: JobClose = {
  result: "done",
  closedAt: "2026-12-14T16:00:00.000Z",
  closedBy: "0193b6a0-7c00-7000-8000-0000000000a1",
  cancelReason: null,
  money: { ...money, parts: [] },
};
const fail = (code: string, status = 409) => ({
  ok: false as const,
  status,
  error: { code, message: code },
});

describe("closeOutcome", () => {
  it("Given a closed job, when the answer comes back, then the outcome holds the API's close", () => {
    expect(closeOutcome({ ok: true, value: { close } })).toEqual({
      kind: "closed",
      close,
    });
  });

  it("Given a 409 parts_above_amount_not_confirmed, when the answer comes back, then the confirm question shows", () => {
    expect(closeOutcome(fail("parts_above_amount_not_confirmed"))).toEqual({
      kind: "confirm_parts",
    });
  });

  it("Given a 409 illegal_status_change or a 404, when the answer comes back, then the job changed", () => {
    expect(closeOutcome(fail("illegal_status_change"))).toEqual({ kind: "changed" });
    expect(closeOutcome(fail("not_found", 404))).toEqual({ kind: "changed" });
  });

  it("Given the network failed, when the answer comes back, then the outcome is offline", () => {
    expect(closeOutcome(fail("service_unavailable", 503))).toEqual({ kind: "offline" });
  });

  it("Given another error, when the answer comes back, then it shows with its message", () => {
    expect(closeOutcome(fail("internal_error", 500))).toEqual({
      kind: "failed",
      error: { code: "internal_error", message: "internal_error" },
    });
  });
});

describe("closedSummary", () => {
  it("Given a done close where the tech holds the cash, when the summary shows, then it shows the API's shares and that the tech owes more", () => {
    expect(closedSummary(close)).toEqual({
      kind: "done",
      keepCents: 8100,
      paid: { ...money, parts: [] },
      move: { kind: "you_owe", cents: 10400 },
    });
  });

  it("Given a card close, when the summary shows, then the business owes the tech more", () => {
    const card = { ...close, money: { ...money, parts: [], balanceChangeCents: 8100 } };
    expect(closedSummary(card).kind === "done" && closedSummary(card)).toMatchObject({
      move: { kind: "owed_to_you", cents: 8100 },
    });
  });

  it("Given a zero move, when the summary shows, then nothing changes in the balance", () => {
    const zero = { ...close, money: { ...money, parts: [], balanceChangeCents: 0 } };
    expect(closedSummary(zero)).toMatchObject({ move: { kind: "none", cents: 0 } });
  });

  it("Given a customer canceled close, when the summary shows, then it has no money", () => {
    expect(
      closedSummary({ ...close, result: "customer_canceled", cancelReason: "Left", money: null }),
    ).toEqual({ kind: "canceled" });
  });
});

// Spec: agent-os/specs/2026-12-27-1800-qa-round
describe("a close saved with no signal", () => {
  const body = { result: "done", amountCents: 16000, paymentMethod: "cash", paidTo: "tech" };
  const preview = {
    amountCents: 16000,
    partsCents: 0,
    techPartsCents: 0,
    paymentMethod: "cash",
    paidTo: "business",
    techPercent: 0,
    techShareCents: 0,
    businessShareCents: 16000,
    balanceChangeCents: 0,
  };
  const linesOf = (parts: object) =>
    savedLines(body as never, { kind: "ready", preview: { ...preview, ...parts } } as never);

  it("Given an owner's own job, then its lines show, whoever the form names as the payer", () => {
    expect(linesOf({}).hasSplit).toBe(true);
  });

  it("Given a tech's job whose split was for another payer, then only what was paid shows", () => {
    expect(linesOf({ techPercent: 35, techShareCents: 5600 }).hasSplit).toBe(false);
  });
});
