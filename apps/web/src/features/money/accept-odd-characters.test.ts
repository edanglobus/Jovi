// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), Accept and pay sends a saved note.
import { correctionReasonSchema, type FixRequest } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { acceptReason } from "./accept";

const ask = (note: string): FixRequest => ({
  id: "0193b6a0-7c00-7000-8000-000000000401",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
  jobNumber: 1043,
  jobTypeName: "Lockout",
  techId: "0193b6a0-7c00-7000-8000-0000000000a2",
  techName: "Dani",
  reason: "wrong_price",
  note,
  createdAt: "2026-12-12T15:40:00.000Z",
  answeredAt: null,
});

describe("accept and pay with an old note (B571)", () => {
  it("Given an ask whose saved note holds a control character or half an emoji, when the owner accepts and pays, then the reason sent is clean; with nothing left it is the ask's reason words", () => {
    const reasons = ["Paid\u0007less \ud83d", "\u0007\ud83d\u0001"].map((note) =>
      acceptReason(ask(note)),
    );

    expect(reasons).toEqual(["Paid less", "Wrong price"]);
  });

  it("Given an ask whose note is over 300 characters with an emoji where it is cut, when the owner accepts and pays, then the contract accepts the reason", () => {
    const note = `${"x".repeat(298)}😀${"y".repeat(50)}`;

    const reason = acceptReason(ask(note));

    expect(correctionReasonSchema.safeParse(reason).error?.issues).toBeUndefined();
  });
});
