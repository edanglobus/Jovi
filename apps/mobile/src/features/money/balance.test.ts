// Spec: agent-os/specs/2026-12-14-1620-close-job-screens (F5 the tech's own balance)
import { describe, expect, it } from "vitest";
import { balanceBusinesses, myBalance } from "./balance";

const me = "0193b6a0-7c00-7000-8000-0000000000a1";
const other = "0193b6a0-7c00-7000-8000-0000000000a2";
const shopA = "0193b6a0-7c00-7000-8000-0000000000b1";
const shopB = "0193b6a0-7c00-7000-8000-0000000000b2";

describe("myBalance", () => {
  it("Given the business owes the tech, when the Money tab shows, then it reads owed to you", () => {
    expect(myBalance([{ techId: me, balanceCents: 21000 }], me)).toEqual({
      kind: "owed_to_you",
      cents: 21000,
    });
  });

  it("Given the tech owes the business, when the Money tab shows, then it reads you owe with a positive amount", () => {
    expect(
      myBalance(
        [
          { techId: other, balanceCents: 500 },
          { techId: me, balanceCents: -43000 },
        ],
        me,
      ),
    ).toEqual({ kind: "you_owe", cents: 43000 });
  });

  it("Given no row or a zero balance, when the Money tab shows, then it reads all settled", () => {
    expect(myBalance([{ techId: other, balanceCents: 500 }], me)).toEqual({
      kind: "settled",
      cents: 0,
    });
    expect(myBalance([{ techId: me, balanceCents: 0 }], me)).toEqual({ kind: "settled", cents: 0 });
  });
});

describe("balanceBusinesses", () => {
  it("Given a person in two businesses, when the Money tab shows, then each business where they see their balance has its own card, in a steady order", () => {
    expect(
      balanceBusinesses({
        [shopB]: ["balance.view_own", "job.accept"],
        [shopA]: ["balance.view_own"],
        "0193b6a0-7c00-7000-8000-0000000000b3": ["job.create"],
      }),
    ).toEqual([shopA, shopB]);
  });
});
