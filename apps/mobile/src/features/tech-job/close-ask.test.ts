// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B903), "The job page": the question that closes a job, and the blue page.
import type { Cents, ClosePreview, JobClose, PreviewView } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { askLine, askTitle, closedWords, savedWords } from "./close-ask";
import { type CloseBody, emptyCloseForm } from "./close-form";

const preview = (parts: Partial<ClosePreview> = {}): ClosePreview =>
  ({
    amountCents: 16_000,
    partsCents: 0,
    techPartsCents: 0,
    techPercent: 35,
    techCutCents: 5_600,
    techShareCents: 5_600,
    businessShareCents: 10_400,
    balanceChangeCents: -10_400,
    paidTo: "tech",
    ...parts,
  }) as ClosePreview;
const ready = (parts?: Partial<ClosePreview>): PreviewView => ({
  kind: "ready",
  preview: preview(parts),
});
/** An owner's own job, as the API answers it. */
const OWNERS = { techPercent: 0, techCutCents: 0, techShareCents: 0, balanceChangeCents: 0 };
const closed = (parts?: Partial<ClosePreview>) =>
  closedWords({ result: "done", money: preview(parts) } as unknown as JobClose, true, {
    method: "cash",
    businessName: "Key Pro",
  });

describe("the question", () => {
  const form = { ...emptyCloseForm(), amountText: "160" };

  it("Given a name or none, a price, and a tax on it, then it asks about what the customer pays", () => {
    expect(askTitle("Lucy Hale", form)).toBe("How did Lucy pay $160?");
    expect(askTitle(null, form)).toBe("How did they pay $160?");
    expect(askTitle("Lucy", { ...form, taxText: "8.25" })).toBe("How did Lucy pay $173.20?");
  });

  it.each([
    [ready(), "You keep $56.00"],
    [ready({ techShareCents: -840 as Cents }), "This job loses money. You pay $8.40 on top."],
    [ready(OWNERS), "You did this job, so all of it goes to the business"],
    [{ kind: "loading" }, "Working out the split…"],
    [{ kind: "offline" }, "The split shows when you're back online"],
    [{ kind: "failed" }, "The split couldn't load"],
    [{ kind: "changed" }, undefined],
    [{ kind: "waiting" }, undefined],
  ] as [PreviewView, string | undefined][])(
    "Given the split is %j, then it says %s",
    (view, line) => {
      expect(askLine(view)).toBe(line);
    },
  );
});

describe("a closed job", () => {
  it("Given money for the tech, then the page says what is theirs, and who gives whom", () => {
    expect(closed()).toEqual({
      title: "$56.00",
      line: "is yours. The job is closed.",
      notes: [],
      rows: [
        { label: "Cash with you", value: "$160.00" },
        { label: "For Key Pro, when you settle up", value: "$104.00" },
      ],
    });
    expect(closed({ balanceChangeCents: 5_600 as Cents })?.notes).toEqual([
      "The business gives you $56.00.",
    ]);
    expect(closed({ balanceChangeCents: 0 as Cents })?.notes).toEqual([]);
  });

  it("Given a loss or zero, then it is said in words, with no minus and no big zero", () => {
    const loss = closed({ techShareCents: -840 as Cents, balanceChangeCents: -840 as Cents });
    expect(loss).toEqual({
      title: "The job is closed",
      line: "It lost money. You pay $8.40 on top.",
      notes: ["You give the business $8.40."],
    });
    const zero = { techShareCents: 0 as Cents, balanceChangeCents: 0 as Cents };
    expect(closed({ ...zero, amountCents: 0 as Cents })?.line).toBe(
      "The customer paid nothing, so there is nothing to split.",
    );
    expect(closed(zero)?.line).toBe("There is nothing for you to keep from this one.");
  });

  it("Given an owner's own job, then it says what came in, with the tax", () => {
    expect(closed({ ...OWNERS, taxCents: 1_320 as Cents })).toEqual({
      title: "$173.20",
      line: "came in. The job is closed.",
      notes: [],
    });
    expect(closed({ ...OWNERS, amountCents: 0 as Cents })?.title).toBe("The job is closed");
  });

  it("Given the customer canceled, then this page has no words for it", () => {
    expect(closedWords({ result: "customer_canceled", money: null } as never, true)).toBeNull();
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given it closed as not paid, then it says what is still to get, and when their part is counted", () => {
    const notPaid = (totalCents: number | null, hasShare = true) =>
      closedWords({ result: "not_paid", money: null, notPaid: { totalCents } } as never, hasShare);
    expect(notPaid(17_320)).toEqual({
      title: "$173.20",
      line: "to get from the customer. The job is closed.",
      notes: ["Your part is counted when it's marked paid."],
    });
    expect(notPaid(17_320, false)?.notes).toEqual([
      "It stays under Not paid until you mark it paid.",
    ]);
    expect(notPaid(null)).toEqual({
      title: "The job is closed",
      line: "The customer didn't pay yet.",
      notes: ["You add the price when it's paid.", "Your part is counted when it's marked paid."],
    });
  });
});

describe("a close saved with no signal", () => {
  const body = (parts: object = {}) =>
    ({
      result: "done",
      amountCents: 16_000,
      paymentMethod: "cash",
      paidTo: "tech",
      ...parts,
    }) as Extract<CloseBody, { result: "done" }>;
  const now = { hasShare: true, state: "waiting" } as const;
  const WAITS = "No signal right now. It sends by itself when you're back online.";

  it("Given the split came before the signal went, then it shows, and says it waits", () => {
    expect(savedWords(body(), ready(), now)).toEqual({
      title: "$56.00",
      line: "is yours. The close is saved on this phone.",
      notes: ["You give the business $104.00.", WAITS],
    });
    expect(savedWords(body(), ready(), { ...now, state: "sent" }).line).toBe(
      "is yours. The job is closed.",
    );
    expect(savedWords(body(), ready(OWNERS), now)).toMatchObject({
      title: "$160.00",
      line: "came in. The close is saved on this phone.",
    });
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given a close as not paid waits, then it says what is to get, and that it is sent later", () => {
    const later = "Your part is counted when it's marked paid.";
    const notPaid = { result: "not_paid", amountCents: 16_000, taxBasisPoints: 825 } as never;
    expect(savedWords(notPaid, { kind: "waiting" }, now)).toEqual({
      title: "$173.20",
      line: "to get from the customer. The close is saved on this phone.",
      notes: [later, WAITS],
    });
    expect(savedWords({ result: "not_paid" } as never, { kind: "waiting" }, now)).toEqual({
      title: "Closed and saved",
      line: "The customer didn't pay yet.",
      notes: ["You add the price when it's paid.", later, WAITS],
    });
  });

  it("Given the API refused it, then it says the job is not closed, with no money", () => {
    expect(savedWords(body(), ready(), { ...now, state: "refused" })).toEqual({
      title: "The job is not closed",
      line: "It couldn't be sent. Today says why.",
      notes: [],
    });
  });

  it("Given they paid the business by card, then what they keep stays and nobody is told to give money", () => {
    expect(savedWords(body({ paidTo: "business" }), ready(), now)).toMatchObject({
      title: "$56.00",
      notes: [WAITS],
    });
  });

  it("Given no split, or one of another amount, then no amount is made up", () => {
    for (const view of [
      { kind: "offline" },
      ready({ amountCents: 9_000 as Cents }),
    ] as PreviewView[]) {
      expect(savedWords(body(), view, now)).toEqual({
        title: "Closed and saved",
        line: WAITS,
        notes: ["What you keep shows in Money once it's sent."],
      });
    }
    expect(savedWords(body(), { kind: "offline" }, { hasShare: false, state: "sent" })).toEqual({
      title: "Closed and saved",
      line: "It's sent now.",
      notes: [],
    });
  });
});
