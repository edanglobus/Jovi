// Spec: agent-os/specs/2026-12-14-2105-close-split-preview (B90: split preview on Parts used,
// "You keep" on Check and close). The numbers shown are the API's, never the app's own split.
import type { ClosePreview } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import {
  addPart,
  changeCount,
  closeBody,
  emptyCloseForm,
  nextAction,
  noPart,
  pickMethod,
  pickPaidTo,
  removePart,
} from "./close-form";
import {
  askPreview,
  CLOSE_PREVIEW_DEBOUNCE_MS,
  previewAnswered,
  previewBody,
  splitCard,
  startPreview,
} from "./close-preview";

const businessId = "0193b6a0-7c00-7000-8000-0000000000b1";
const cylinder = { name: "Cylinder", eachCents: 4000, count: 1, paidBy: "tech" as const };
const screw = { name: "Screw", eachCents: 50, count: 2, paidBy: "business" as const };

/** $200 by cash, one $40 part the tech paid. */
const filledForm = () => ({
  ...pickMethod({ ...emptyCloseForm(), amountText: "200" }, "cash"),
  parts: [cylinder],
});

const preview = (change: Partial<ClosePreview> = {}): ClosePreview => ({
  amountCents: 20000,
  partsCents: 4000,
  techPartsCents: 4000,
  paidTo: "tech",
  techPercent: 35,
  techCutCents: 5600,
  techShareCents: 9600,
  businessShareCents: 10400,
  balanceChangeCents: -10400,
  ...change,
});

const answer = (value: ClosePreview) => ({ ok: true as const, value: { preview: value } });
const fail = (code: string, status = 409) => ({
  ok: false as const,
  status,
  error: { code, message: code },
});

describe("Close the job: the split", () => {
  it("Given the amount and method are set, when the tech adds, removes or counts a part or changes paid to, then the app asks for a new preview after the debounce and shows You keep and what the tech gives the business from the answer", () => {
    const form = filledForm();
    const first = previewBody(businessId, form, null);

    const changes = [
      { ...form, parts: addPart(form.parts, screw) },
      { ...form, parts: removePart(form.parts, 0) },
      { ...form, parts: changeCount(form.parts, 0, 1) },
      pickPaidTo(form, "business"),
    ].map((next) => previewBody(businessId, next, null));
    const asked = askPreview(startPreview(), first);
    const shown = previewAnswered(asked.state, asked.ticket ?? -1, answer(preview()));

    expect(CLOSE_PREVIEW_DEBOUNCE_MS).toBe(300);
    expect(first).toEqual({
      businessId,
      amountCents: 20000,
      parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
      paymentMethod: "cash",
      paidTo: "tech",
    });
    for (const changed of changes) {
      expect(changed).not.toBeNull();
      expect(changed).not.toEqual(first);
    }
    expect(splitCard(shown.view)).toEqual({
      kind: "split",
      lines: [
        { key: "keep", label: "You keep", amount: "$96.00", look: "positive" },
        { key: "move", label: "You give the business", amount: "$104.00" },
      ],
      note: "$40.00 back for parts, plus 35%: $56.00",
    });
  });

  // Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
  it("Given an owner's own job, then it all goes to the business; a tech whose share is 0 but who holds the money still gives it", () => {
    const none = { techPercent: 0, techPartsCents: 0, techCutCents: 0, techShareCents: 0 };
    const own = preview({
      ...none,
      paidTo: "business",
      businessShareCents: 20000,
      balanceChangeCents: 0,
    });
    const holds = preview({ ...none, businessShareCents: 20000, balanceChangeCents: -20000 });

    const cards = [own, holds].map((one) => splitCard({ kind: "ready", preview: one }));

    expect(cards[0]).toEqual({
      kind: "split",
      lines: [
        { key: "business", label: "Goes to the business", amount: "$200.00", look: "positive" },
      ],
      note: "No split: all of it goes to the business.",
    });
    expect(cards[1]).toMatchObject({
      lines: [{ label: "You keep" }, { label: "You give the business", amount: "$200.00" }],
    });
  });

  it("Given two previews were asked and the older answer comes last, when it arrives, then it is dropped and the newest form's answer shows", () => {
    const older = askPreview(startPreview(), previewBody(businessId, filledForm(), null));
    const newer = askPreview(
      older.state,
      previewBody(businessId, pickPaidTo(filledForm(), "business"), null),
    );
    const newest = preview({ paidTo: "business", balanceChangeCents: 9600 });

    const afterNewer = previewAnswered(newer.state, newer.ticket ?? -1, answer(newest));
    const afterOlder = previewAnswered(afterNewer, older.ticket ?? -1, answer(preview()));

    expect(older.ticket).not.toBeNull();
    expect(newer.ticket).not.toBe(older.ticket);
    expect(afterOlder.view).toEqual({ kind: "ready", preview: newest });
  });

  it("Given no amount or no method yet, when the page shows, then no preview is asked and the card says the split shows after them", () => {
    const noAmount = pickMethod(emptyCloseForm(), "cash");
    const noMethod = { ...emptyCloseForm(), amountText: "200" };

    const asked = askPreview(startPreview(), previewBody(businessId, noMethod, null));
    const card = splitCard(asked.state.view);

    expect(previewBody(businessId, noAmount, null)).toBeNull();
    expect(previewBody(businessId, noMethod, null)).toBeNull();
    expect(asked.ticket).toBeNull();
    expect(card.kind).toBe("message");
    expect(card.kind === "message" && t(card.textKey)).toMatch(/split shows after/i);
  });

  it('Given the preview is loading, failed or the phone is offline, when the page shows, then the card shows loading, "The split couldn\'t load" with Try again, or "The split shows when you\'re back online", and Close job still works', () => {
    const asked = askPreview(startPreview(), previewBody(businessId, filledForm(), null));
    const ticket = asked.ticket ?? -1;

    const loading = splitCard(asked.state.view);
    const failed = splitCard(
      previewAnswered(asked.state, ticket, fail("internal_error", 500)).view,
    );
    const offline = splitCard(
      previewAnswered(asked.state, ticket, fail("service_unavailable", 503)).view,
    );

    expect(loading).toEqual({ kind: "loading" });
    expect(failed).toMatchObject({ kind: "message", retry: true });
    expect(failed.kind === "message" && t(failed.textKey)).toBe("The split couldn't load");
    expect(offline).toMatchObject({ kind: "message", retry: false });
    expect(offline.kind === "message" && t(offline.textKey)).toBe(
      "The split shows when you're back online",
    );
    expect(nextAction(filledForm(), noPart())).toBe("send");
  });
});

describe("You keep and You give (B353)", () => {
  const split = (change: Partial<ClosePreview>) => {
    const card = splitCard({ kind: "ready", preview: preview(change) });
    if (card.kind !== "split") throw new Error("no split");
    return card;
  };

  it("Given the business has the money, then the second line is what it gives the tech", () => {
    const { lines } = split({ paidTo: "business", balanceChangeCents: 9600 });

    expect(lines.map((line) => line.label)).toEqual(["You keep", "The business gives you"]);
    expect(lines[1]?.amount).toBe("$96.00");
  });

  it("Given the balance does not change, then there is only You keep", () => {
    expect(split({ balanceChangeCents: 0 }).lines).toHaveLength(1);
  });

  it("Given no parts of the tech, then the note is only the percent", () => {
    expect(split({ techPartsCents: 0 }).note).toBe("35%: $56.00");
  });

  it("Given parts that cost more than the job, then a loss has its own words, never a minus or green", () => {
    const { lines, note } = split({
      techPartsCents: 0,
      techCutCents: -3150,
      techShareCents: -3150,
      balanceChangeCents: -4150,
    });

    expect(lines).toEqual([
      { key: "keep", label: "You pay on top", amount: "$31.50" },
      { key: "move", label: "You give the business", amount: "$41.50" },
    ]);
    expect(note).toBe("35% of the loss: $31.50");
    expect(split({ techCutCents: -350 }).note).toBe(
      "$40.00 back for parts, minus 35% of the loss: $3.50",
    );
  });

  it("Given the preview failed or the phone is offline, when the tech taps Close job, then the close is still sent (or queued offline, B28) as before", () => {
    const asked = askPreview(startPreview(), previewBody(businessId, filledForm(), null));
    const ticket = asked.ticket ?? -1;
    const failed = previewAnswered(asked.state, ticket, fail("internal_error", 500));
    const offline = previewAnswered(asked.state, ticket, fail("service_unavailable", 503));

    const body = closeBody(businessId, { kind: "done", form: filledForm() }, false, null);

    expect([failed.view.kind, offline.view.kind]).toEqual(["failed", "offline"]);
    expect(nextAction(filledForm(), noPart())).toBe("send");
    expect(body).toMatchObject({ result: "done", amountCents: 20000, paymentMethod: "cash" });
  });

  it('Given a 404 or 409 on the preview, when the answer comes back, then "This job changed or is no longer yours" shows and nothing typed is lost', () => {
    const form = filledForm();
    const asked = askPreview(startPreview(), previewBody(businessId, form, null));
    const ticket = asked.ticket ?? -1;

    const gone = previewAnswered(asked.state, ticket, fail("not_found", 404));
    const moved = previewAnswered(asked.state, ticket, fail("illegal_status_change"));
    const card = splitCard(gone.view);

    expect([gone.view.kind, moved.view.kind]).toEqual(["changed", "changed"]);
    expect(card.kind === "message" && t(card.textKey)).toBe(
      "This job changed or is no longer yours.",
    );
    expect(form).toEqual(filledForm());
    // An owner who closes a tech's job (B522): it never was theirs.
    const forOwner = splitCard(gone.view, "Dani");
    expect(forOwner.kind === "message" && t(forOwner.textKey)).toBe(
      "This job changed. Nothing was saved from here.",
    );
  });
});

// Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B572)
describe("own id on the split", () => {
  it("Given a filled close form, when the split is asked, then the preview body has the caller's id as `techId`", () => {
    const caller = "0193b6a0-7c00-7000-8000-0000000000a0";

    const body = previewBody(businessId, filledForm(), caller);

    expect(body).toMatchObject({ amountCents: 20000, techId: caller });
  });
});
