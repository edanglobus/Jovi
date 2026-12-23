// Spec: agent-os/specs/2026-12-14-1620-close-job-screens (F4 close form)
import { closeJob, MAX_CLOSE_CENTS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import {
  addPart,
  amountCents,
  canGoOn,
  changeCount,
  closeBody,
  closeKey,
  emailFrom,
  emailProblem,
  emptyCloseForm,
  needsPartsConfirm,
  nextAction,
  partsTotals,
  pickGroup,
  pickMethod,
  pickPaidTo,
  priceCents,
  removePart,
  typeAmount,
} from "./close-form";

const businessId = "0193b6a0-7c00-7000-8000-0000000000b1";
const typeAll = (keys: string[]) =>
  keys.reduce((text, key) => typeAmount(text, key as Parameters<typeof typeAmount>[1]), "");

describe("typeAmount and amountCents", () => {
  it("Given the number pad, when the tech types 1, 8, 5, '.', 5, then the amount is 18550 cents", () => {
    const text = typeAll(["1", "8", "5", ".", "5"]);
    expect(text).toBe("185.5");
    expect(amountCents(text)).toBe(18550);
  });

  it("Given two decimals, when a third decimal is typed, then it is ignored", () => {
    expect(typeAll(["9", ".", "9", "9", "9"])).toBe("9.99");
  });

  it("Given a '.', when a second '.' is typed, then it is ignored", () => {
    expect(typeAll(["4", ".", ".", "5"])).toBe("4.5");
  });

  it("Given an amount at the close limit, when another digit would pass it, then it is ignored", () => {
    const limit = String(MAX_CLOSE_CENTS / 100);
    expect(typeAll([...limit.split(""), "1"])).toBe(limit);
  });

  it("Given typed keys, when delete is tapped, then the last key goes", () => {
    expect(typeAll(["1", "2", ".", "delete", "delete"])).toBe("1");
  });

  it("Given a leading zero, when a digit is typed, then the zero is replaced", () => {
    expect(typeAll(["0", "7"])).toBe("7");
    expect(typeAll([".", "5"])).toBe("0.5");
    expect(amountCents("0.5")).toBe(50);
  });

  it("Given nothing typed, when the amount is read, then it is 0 cents", () => {
    expect(amountCents("")).toBe(0);
  });
});

describe("pickMethod and pickPaidTo", () => {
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
});

describe("parts", () => {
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
});

describe("closeBody", () => {
  it("Given a done close, when the body is built, then it holds the amount, part lines in cents, method, paid to and the confirm flag", () => {
    const form = {
      ...pickMethod(emptyCloseForm(), "cash"),
      amountText: "185",
      parts: [{ name: " Wire nuts ", eachCents: 1820, count: 2, paidBy: "tech" as const }],
    };
    expect(closeBody(businessId, { kind: "done", form }, true)).toEqual({
      businessId,
      result: "done",
      amountCents: 18500,
      parts: [{ name: "Wire nuts", quantity: 2, costCents: 3640, paidBy: "tech" }],
      paymentMethod: "cash",
      paidTo: "tech",
      confirmPartsAboveAmount: true,
    });
  });

  it("Given Customer canceled with an empty reason, when the body is built, then there is none to send", () => {
    expect(closeBody(businessId, { kind: "canceled", reason: "   " }, false)).toBeNull();
  });

  it("Given Customer canceled with a reason, when the body is built, then it is customer_canceled with no money", () => {
    expect(closeBody(businessId, { kind: "canceled", reason: " Customer left " }, false)).toEqual({
      businessId,
      result: "customer_canceled",
      cancelReason: "Customer left",
    });
  });

  it("Given no payment method yet, when the body is built, then there is none to send", () => {
    const form = { ...emptyCloseForm(), amountText: "10" };
    expect(closeBody(businessId, { kind: "done", form }, false)).toBeNull();
  });
});

describe("closeKey", () => {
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
});

describe("priceCents", () => {
  it("Given a typed part price, when it is read, then it is cents, and anything else is no price", () => {
    expect(priceCents("6.40")).toBe(640);
    expect(priceCents(" 18.2 ")).toBe(1820);
    expect(priceCents("7")).toBe(700);
    expect(priceCents("0")).toBeNull();
    expect(priceCents("1.234")).toBeNull();
    expect(priceCents("-3")).toBeNull();
    expect(priceCents("abc")).toBeNull();
    expect(priceCents(String(MAX_CLOSE_CENTS / 100 + 1))).toBeNull();
    expect(priceCents(String(MAX_CLOSE_CENTS / 100))).toBe(MAX_CLOSE_CENTS);
  });
});

describe("nextAction", () => {
  const dear = [{ name: "Lock", eachCents: 5000, count: 1, paidBy: "tech" as const }];

  it("Given steps 1 and 2 of a done close, when the footer is tapped, then the next step shows", () => {
    expect(nextAction("done", 1, 0, [])).toBe("next");
    expect(nextAction("done", 2, 4000, dear)).toBe("next");
  });

  it("Given Check and close with parts above the amount, when Close job is tapped, then the F4 question shows first", () => {
    expect(nextAction("done", 3, 4000, dear)).toBe("confirm");
    expect(nextAction("done", 3, 5000, dear)).toBe("send");
  });

  it("Given Customer canceled, when the footer is tapped, then it sends", () => {
    expect(nextAction("canceled", 1, 0, [])).toBe("send");
  });
});

describe("pickGroup", () => {
  it("Given Cash was picked, when the tech taps Other, then no method is picked until Check, Zelle or Venmo is", () => {
    const cash = pickMethod(emptyCloseForm(), "cash");
    expect(pickGroup(cash, "other").paymentMethod).toBeNull();
    expect(
      closeBody(
        businessId,
        { kind: "done", form: { ...pickGroup(cash, "other"), amountText: "5" } },
        false,
      ),
    ).toBeNull();
  });

  it("Given Zelle was picked, when the tech taps Other again, then Zelle stays", () => {
    expect(pickGroup(pickMethod(emptyCloseForm(), "zelle"), "other").paymentMethod).toBe("zelle");
  });

  it("Given Cash or Card, when it is tapped, then it is the method with its paid to", () => {
    expect(pickGroup(emptyCloseForm(), "card")).toMatchObject({
      paymentMethod: "card",
      paidTo: "business",
    });
  });
});

describe("part line limit", () => {
  const big = { name: "Safe", eachCents: MAX_CLOSE_CENTS / 2, count: 1, paidBy: "tech" as const };

  it("Given a line that would cost more than the close limit, when it is added or counted up, then it is refused", () => {
    expect(addPart([], { ...big, count: 3 })).toEqual([]);
    const parts = addPart([], big);
    expect(changeCount(changeCount(parts, 0, 1), 0, 1)[0]?.count).toBe(2);
  });
});

// Spec: agent-os/specs/2026-12-19-0425-customer-email-field (B133, Close the job on the phone)
describe("close customer email", () => {
  const work = (email: string | null) => ({
    customer: { name: "Dana", phone: "+15551234567", email },
  });
  const done = (email: string) => ({
    kind: "done" as const,
    form: { ...pickMethod(emptyCloseForm(), "cash"), amountText: "185", email },
  });

  it('Given the work view customer email "dana@example.com" (the tech\'s own job), when the close form starts, then the email field holds "dana@example.com"', () => {
    const form = { ...emptyCloseForm(), email: emailFrom(work("dana@example.com")) };

    expect(form.email).toBe("dana@example.com");
  });

  it("Given the work view customer email null (a job the owner made), when the close form starts, then the email field is empty", () => {
    const form = { ...emptyCloseForm(), email: emailFrom(work(null)) };

    expect(form.email).toBe("");
    expect(emptyCloseForm().email).toBe("");
  });

  it('Given a done close with email " Dana@Example.com ", when the body is built, then customerEmail is "dana@example.com"', () => {
    const choice = done(" Dana@Example.com ");

    const body = closeBody(businessId, choice, false);

    expect(body).toMatchObject({ result: "done", customerEmail: "dana@example.com" });
  });

  it("Given a done close with email empty, when the body is built, then it has no customerEmail", () => {
    const choice = done("");

    const body = closeBody(businessId, choice, false);

    expect(body).toMatchObject({ result: "done" });
    expect(body).not.toHaveProperty("customerEmail");
  });

  it('Given a done close with email "dana@", when the body is built, then it is refused (null) and the problem is emailInvalid', () => {
    const choice = done("dana@");

    const body = closeBody(businessId, choice, false);

    expect(body).toBeNull();
    expect(emailProblem(choice.form.email)).toBe("emailInvalid");
    expect(emailProblem("dana@example.com")).toBeNull();
    expect(emailProblem("")).toBeNull();
  });

  it('Given a done close with email "dana@", when the footer shows (any step, also before the parts question), then it is disabled', () => {
    expect(canGoOn(done("dana@").form)).toBe(false);
    expect(canGoOn(done("dana@example.com").form)).toBe(true);
    expect(canGoOn(done("").form)).toBe(true);
    expect(canGoOn(emptyCloseForm())).toBe(false);
  });

  it("Given a customer canceled close, when the body is built, then it has no customerEmail", () => {
    const body = closeBody(businessId, { kind: "canceled", reason: "Customer left" }, false);

    expect(body).not.toBeNull();
    expect(body).not.toHaveProperty("customerEmail");
  });

  it('Given the Close the job screen text, when it is read, then the email label is "Customer email (optional)" and the hint is "For the receipt and review request."', () => {
    const label = t("close.email.label");
    const hint = t("close.email.hint");

    expect(label).toBe("Customer email (optional)");
    expect(hint).toBe("For the receipt and review request.");
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("the text of a customer canceled reason", () => {
  it("Given a close reason with an invisible control character, when the app builds the body, then it is gone and the lines stay", () => {
    const reason = "Gate\u0000\u000742\r\nDog\t😀\nBye \ud83d";

    const body = closeBody(businessId, { kind: "canceled", reason }, false);

    expect(body).toMatchObject({ cancelReason: "Gate 42\nDog\t😀\nBye" });
    expect(closeJob.body.safeParse(body).success).toBe(true);
  });

  it("Given a reason of control characters only, when it is typed, then it counts as blank", () => {
    const typed = ["\u0000", "\u0007 \u009f", "\ud83d"];

    const bodies = typed.map((reason) =>
      closeBody(businessId, { kind: "canceled", reason }, false),
    );

    expect(bodies).toEqual([null, null, null]);
  });
});
