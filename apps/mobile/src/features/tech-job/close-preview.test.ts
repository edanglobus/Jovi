// Spec: agent-os/specs/2026-12-14-2105-close-split-preview (B90: split preview on Parts used,
// "You keep" on Check and close). The numbers shown are the API's, never the app's own split.
import { type Cents, type ClosePreview, formatMoney } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import {
  addPart,
  changeCount,
  closeBody,
  emptyCloseForm,
  nextAction,
  pickMethod,
  pickPaidTo,
  removePart,
} from "./close-form";
import {
  askPreview,
  CLOSE_PREVIEW_DEBOUNCE_MS,
  checkLines,
  previewAnswered,
  previewBody,
  previewCard,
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
const money = (cents: number) => formatMoney(cents as Cents);

describe("Parts used: split preview", () => {
  it("Given the amount and method are set, when the tech adds, removes or counts a part or changes paid to, then the app asks for a new preview after the debounce and shows Collected, Parts back to you and Your share (P%) from the answer", () => {
    const form = filledForm();
    const first = previewBody(businessId, form);

    const changes = [
      { ...form, parts: addPart(form.parts, screw) },
      { ...form, parts: removePart(form.parts, 0) },
      { ...form, parts: changeCount(form.parts, 0, 1) },
      pickPaidTo(form, "business"),
    ].map((next) => previewBody(businessId, next));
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
    expect(previewCard(shown.view)).toEqual({
      kind: "split",
      collectedCents: 20000,
      partsBackCents: 4000,
      cutCents: 5600,
      percent: 35,
    });
  });

  it("Given two previews were asked and the older answer comes last, when it arrives, then it is dropped and the newest form's answer shows", () => {
    const older = askPreview(startPreview(), previewBody(businessId, filledForm()));
    const newer = askPreview(
      older.state,
      previewBody(businessId, pickPaidTo(filledForm(), "business")),
    );
    const newest = preview({ paidTo: "business", balanceChangeCents: 9600 });

    const afterNewer = previewAnswered(newer.state, newer.ticket ?? -1, answer(newest));
    const afterOlder = previewAnswered(afterNewer, older.ticket ?? -1, answer(preview()));

    expect(older.ticket).not.toBeNull();
    expect(newer.ticket).not.toBe(older.ticket);
    expect(afterOlder.view).toEqual({ kind: "ready", preview: newest });
  });

  it("Given no amount or no method yet, when Parts used shows, then no preview is asked and the card says the split shows after them", () => {
    const noAmount = pickMethod(emptyCloseForm(), "cash");
    const noMethod = { ...emptyCloseForm(), amountText: "200" };

    const asked = askPreview(startPreview(), previewBody(businessId, noMethod));
    const card = previewCard(asked.state.view);

    expect(previewBody(businessId, noAmount)).toBeNull();
    expect(previewBody(businessId, noMethod)).toBeNull();
    expect(asked.ticket).toBeNull();
    expect(card.kind).toBe("message");
    expect(card.kind === "message" && t(card.textKey)).toMatch(/split shows after/i);
  });

  it('Given the preview is loading, failed or the phone is offline, when Parts used shows, then the card shows loading, "The split couldn\'t load" with Try again, or "The split shows when you\'re back online", and Continue still works', () => {
    const asked = askPreview(startPreview(), previewBody(businessId, filledForm()));
    const ticket = asked.ticket ?? -1;

    const loading = previewCard(asked.state.view);
    const failed = previewCard(
      previewAnswered(asked.state, ticket, fail("internal_error", 500)).view,
    );
    const offline = previewCard(
      previewAnswered(asked.state, ticket, fail("service_unavailable", 503)).view,
    );

    expect(loading).toEqual({ kind: "loading" });
    expect(failed).toMatchObject({ kind: "message", retry: true });
    expect(failed.kind === "message" && t(failed.textKey)).toBe("The split couldn't load");
    expect(offline).toMatchObject({ kind: "message", retry: false });
    expect(offline.kind === "message" && t(offline.textKey)).toBe(
      "The split shows when you're back online",
    );
    expect(nextAction("done", 2, 20000, filledForm().parts)).toBe("next");
  });
});

describe("Check and close: You keep", () => {
  it('Given a preview answer, when Check and close shows, then "You keep" is the API\'s tech share and the "How it\'s split" line uses its percent', () => {
    const lines = checkLines(preview({ techPercent: 30, techShareCents: 8800 }));

    const howSplit = t(lines.howSplit.textKey, lines.howSplit.params);

    expect(lines.keepCents).toBe(8800);
    expect(howSplit).toContain("30% to you");
    expect(howSplit).toContain("70% to the business");
  });

  it('Given a balance change below zero, above zero or zero, when Check and close shows, then it says "$X to the business, added to your balance", "The business owes you $X" or "Nothing to settle"', () => {
    const text = (balanceChangeCents: number) => {
      const { move } = checkLines(preview({ balanceChangeCents }));
      return t(move.textKey, { amount: money(move.cents) });
    };

    const owes = text(-10400);
    const owed = text(9600);
    const none = text(0);

    expect(owes).toBe("$104.00 to the business, added to your balance");
    expect(owed).toBe("The business owes you $96.00");
    expect(none).toBe("Nothing to settle");
  });

  it("Given the preview failed or the phone is offline, when the tech taps Close job, then the close is still sent (or queued offline, B28) as before", () => {
    const asked = askPreview(startPreview(), previewBody(businessId, filledForm()));
    const ticket = asked.ticket ?? -1;
    const failed = previewAnswered(asked.state, ticket, fail("internal_error", 500));
    const offline = previewAnswered(asked.state, ticket, fail("service_unavailable", 503));

    const body = closeBody(businessId, { kind: "done", form: filledForm() }, false);

    expect([failed.view.kind, offline.view.kind]).toEqual(["failed", "offline"]);
    expect(nextAction("done", 3, 20000, filledForm().parts)).toBe("send");
    expect(body).toMatchObject({ result: "done", amountCents: 20000, paymentMethod: "cash" });
  });

  it('Given a 404 or 409 on the preview, when the answer comes back, then "This job changed or is no longer yours" shows and nothing typed is lost', () => {
    const form = filledForm();
    const asked = askPreview(startPreview(), previewBody(businessId, form));
    const ticket = asked.ticket ?? -1;

    const gone = previewAnswered(asked.state, ticket, fail("not_found", 404));
    const moved = previewAnswered(asked.state, ticket, fail("illegal_status_change"));
    const card = previewCard(gone.view);

    expect([gone.view.kind, moved.view.kind]).toEqual(["changed", "changed"]);
    expect(card.kind === "message" && t(card.textKey)).toBe(
      "This job changed or is no longer yours.",
    );
    expect(form).toEqual(filledForm());
  });
});
