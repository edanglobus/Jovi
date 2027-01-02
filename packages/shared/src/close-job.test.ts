// Spec: agent-os/specs/2026-12-23-0016-web-close-job (B321): the close rules both apps use. The
// cases of the moved rules are the phone's, unchanged; the phone's own tests stay as they are.
import { describe, expect, it } from "vitest";
import {
  addPart,
  askPreview,
  changeCount,
  closeBody,
  closeJob,
  closeKey,
  closeOutcome,
  closeShown,
  doneCloseBody,
  donePreviewBody,
  fitLongEdge,
  MAX_CLOSE_CENTS,
  needsPartsConfirm,
  PHOTO_LONG_EDGE,
  partsTotals,
  photoRuleFor,
  pickMethod,
  pickPaidTo,
  previewAnswered,
  previewJobClose,
  removePart,
  startPreview,
} from "./index";

const businessId = "0193b6a0-7c00-7000-8000-0000000000b1";
const emptyCloseForm = () => ({
  paymentMethod: null,
  paidTo: "tech" as const,
  paidToByHand: false,
});

describe("Given the rules moved to `@jovi/shared`, then every phone close test passes with no change to its lines", () => {
  it("Given a payment method, when it is picked, then paid to starts as me for cash, check, Zelle and Venmo and the business for card", () => {
    const form = emptyCloseForm();
    for (const method of ["cash", "check", "zelle", "venmo"] as const) {
      expect(pickMethod(form, method).paidTo).toBe("tech");
    }
    expect(pickMethod(form, "card").paidTo).toBe("business");
  });

  it("Given the tech switched paid to by hand, when they pick another method, then their pick stays", () => {
    const switched = pickPaidTo(pickMethod(emptyCloseForm(), "cash"), "business");
    expect(pickMethod(switched, "zelle").paidTo).toBe("business");
    expect(pickMethod(switched, "zelle").paymentMethod).toBe("zelle");
  });

  const capacitor = {
    name: "Run capacitor",
    eachCents: 640,
    count: 2,
    paidBy: "business" as const,
  };
  const nuts = { name: "Wire nuts", eachCents: 1820, count: 1, paidBy: "tech" as const };

  it("Given parts with price each and count, when the totals show, then each line costs price × count and the totals split by who paid", () => {
    const parts = addPart(addPart([], capacitor), nuts);
    expect(partsTotals(parts)).toEqual({
      lines: 2,
      totalCents: 3100,
      customerCents: 0,
      techPaidCents: 1820,
      businessPaidCents: 1280,
    });
  });

  it("Given a part line, when its count changes, then it stays between 1 and 999", () => {
    const parts = addPart([], capacitor);
    expect(changeCount(parts, 0, -1)[0]?.count).toBe(1);
    expect(changeCount(parts, 0, -5)[0]?.count).toBe(1);
    expect(changeCount([{ ...capacitor, count: 999 }], 0, 1)[0]?.count).toBe(999);
  });

  it("Given a part with no name or no price, when it is added, then it is not added", () => {
    expect(addPart([], { ...capacitor, name: "  " })).toEqual([]);
    expect(addPart([], { ...capacitor, eachCents: 0 })).toEqual([]);
  });

  it("Given 50 parts, when another is added, then it is not added (the API limit)", () => {
    const fifty = Array.from({ length: 50 }, () => capacitor);
    expect(addPart(fifty, nuts)).toHaveLength(50);
  });

  it("Given a part line, when it is removed, then the others stay", () => {
    expect(removePart([capacitor, nuts], 0)).toEqual([nuts]);
  });

  it("Given parts that cost more than the amount, when the tech closes, then the confirm question is needed", () => {
    expect(needsPartsConfirm(1000, [nuts])).toBe(true);
    expect(needsPartsConfirm(1820, [nuts])).toBe(false);
  });

  const big = { name: "Safe", eachCents: MAX_CLOSE_CENTS / 2, count: 1, paidBy: "tech" as const };

  it("Given a line that would cost more than the close limit, when it is added or counted up, then it is refused", () => {
    expect(addPart([], { ...big, count: 3 })).toEqual([]);
    const parts = addPart([], big);
    expect(changeCount(changeCount(parts, 0, 1), 0, 1)[0]?.count).toBe(2);
  });

  const body = { businessId, result: "customer_canceled", cancelReason: "Left" } as const;
  let n = 0;
  const newId = () => `key-${++n}`;

  it("Given the same close sent again after a lost answer, when it is sent, then it uses the same key", () => {
    const first = closeKey(null, body, newId);
    expect(closeKey(first, { ...body }, newId).key).toBe(first.key);
  });

  it("Given a changed body, when it is sent, then it uses a new key", () => {
    const first = closeKey(null, body, newId);
    expect(closeKey(first, { ...body, cancelReason: "Gone" }, newId).key).not.toBe(first.key);
  });

  it("Given two previews were asked and the older answer comes last, when it arrives, then it is dropped", () => {
    const asked = { businessId, amountCents: 100, paymentMethod: "cash" as const };
    const first = askPreview(startPreview(), asked);
    const second = askPreview(first.state, asked);
    const late = { ok: false as const, error: { code: "not_found", message: "" } };

    const state = previewAnswered(second.state, first.ticket as number, late);

    expect(state.view).toEqual({ kind: "loading" });
  });

  it("Given a 409 illegal_status_change or a 404, when the answer comes back, then the job changed", () => {
    for (const code of ["illegal_status_change", "not_found"]) {
      expect(closeOutcome({ ok: false, error: { code, message: "" } })).toEqual({
        kind: "changed",
      });
    }
  });

  it("Given a 4000 x 3001 photo, when its size is worked out, then the long edge is exactly 1600 and both sides are whole pixels", () => {
    expect(fitLongEdge(4000, 3001, PHOTO_LONG_EDGE)).toEqual({ width: 1600, height: 1200 });
    expect(photoRuleFor("photo")).toEqual({ longEdge: 1600, quality: 0.7 });
  });
});

// Spec: agent-os/specs/2026-12-23-2336-close-for-the-seen-tech (B535)
describe("the tech the form was made for", () => {
  it("Given a close form with no `techId`, as on the phone, then its close and preview bodies have no `techId`", () => {
    const phone = {
      businessId,
      amountCents: 20_000,
      parts: [],
      paymentMethod: "cash" as const,
      paidTo: "tech" as const,
    };
    const web = { ...phone, techId: "0193b6a0-7c00-7000-8000-0000000000a1" };

    const without = [donePreviewBody(phone), doneCloseBody(phone, false)];
    const withOne = [donePreviewBody(web), doneCloseBody(web, false)];

    expect(without.map((body) => "techId" in body)).toEqual([false, false]);
    // The other side of the rule, so "none" is not true only because nothing ever sends it.
    expect(withOne).toMatchObject([{ techId: web.techId }, { techId: web.techId }]);
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("the text of a part name", () => {
  const typed = (name: string) => ({ name, eachCents: 500, count: 1, paidBy: "tech" as const });

  it("Given a part name with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", () => {
    const close = {
      businessId,
      amountCents: 20_000,
      parts: [typed("Dead\tbolt"), typed("Pins\r\nset \ud83d")],
      paymentMethod: "cash" as const,
      paidTo: "tech" as const,
    };

    const preview = donePreviewBody(close);
    const body = doneCloseBody(close, false);

    for (const { parts } of [preview, body]) {
      expect(parts?.map((part) => part.name)).toEqual(["Dead bolt", "Pins set"]);
    }
    expect(previewJobClose.body.safeParse(preview).success).toBe(true);
    expect(closeJob.body.safeParse(body).success).toBe(true);
  });

  it("Given a part name of control characters only, when it is typed, then it counts as blank", () => {
    const names = ["\u0000", "\u0007 \u009f", "\ud83d"];

    const added = names.map((name) => addPart([], typed(name)));

    expect(added).toEqual([[], [], []]);
  });
});

// Spec: agent-os/specs/2026-12-26-0500-phone-owner-close (B522): one rule for web and phone.
describe("when Close job shows", () => {
  const all = ["new", "offered", "accepted", "on_the_way", "arrived", "done", "canceled"] as const;

  it("Given each status, then who sees all jobs closes from Accepted on, others from Arrived", () => {
    const shown = (canClose: boolean, canSeeAll: boolean) =>
      all.filter((status) => closeShown(status, { canClose, canSeeAll }));

    expect(shown(true, true)).toEqual(["accepted", "on_the_way", "arrived"]);
    expect(shown(true, false)).toEqual(["arrived"]);
    expect(shown(false, true)).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
describe("a close the customer pays later", () => {
  const parts = [{ name: "Deadbolt", eachCents: 4000, count: 2, paidBy: "business" as const }];
  const notPaid = { businessId, amountCents: 20_000, parts, paymentMethod: null };

  it("Given a price, then the body has it with the parts and the tax, and says nothing of how they paid", () => {
    const body = closeBody({ ...notPaid, taxBasisPoints: 825, nextTimeNote: " Dog " }, false);

    expect(body).toEqual({
      businessId,
      result: "not_paid",
      amountCents: 20_000,
      parts: [{ name: "Deadbolt", quantity: 2, costCents: 8000, paidBy: "business" }],
      confirmPartsAboveAmount: false,
      taxBasisPoints: 825,
      nextTimeNote: "Dog",
    });
    expect(closeJob.body.safeParse(body).success).toBe(true);
  });

  it("Given no price yet, then the body leaves it out, and no parts are above it", () => {
    const body = closeBody({ ...notPaid, amountCents: null }, false);

    expect("amountCents" in body).toBe(false);
    expect(closeJob.body.safeParse(body).success).toBe(true);
    expect(needsPartsConfirm(null, parts)).toBe(false);
    expect(needsPartsConfirm(7999, parts)).toBe(true);
  });

  it("Given a paid close, then the body is the one from before, so its key stays the same", () => {
    const paid = { ...notPaid, paymentMethod: "cash" as const, paidTo: "tech" as const };

    expect(closeBody(paid, true)).toEqual(doneCloseBody(paid, true));
  });
});
