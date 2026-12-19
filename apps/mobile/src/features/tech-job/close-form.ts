// The close form (F4): number pad, payment method, paid to, parts and the body to send. The API
// splits the money; this only collects what the tech typed. Spec: 2026-12-14-1620-close-job-screens
import {
  type closeJob,
  customerEmailSchema,
  defaultPaidTo,
  MAX_CLOSE_CENTS,
  type MoneyParty,
  type PaymentMethod,
} from "@jovi/shared";

export type AmountKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "." | "delete";

/** The contract's part line limit and count range. */
const MAX_PARTS = 50;
const MAX_COUNT = 999;

/** Cents from typed text, by string math: floats never touch money. */
export function amountCents(text: string): number {
  if (text === "") return 0;
  const [whole = "", fraction = ""] = text.split(".");
  return Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0"));
}

/** One key on the number pad. A key that would break the amount is ignored. */
export function typeAmount(text: string, key: AmountKey): string {
  if (key === "delete") return text.slice(0, -1);
  if (key === ".") {
    if (text.includes(".")) return text;
    return text === "" ? "0." : `${text}.`;
  }
  const [, fraction] = text.split(".");
  if (fraction !== undefined && fraction.length >= 2) return text;
  const next = text === "0" ? key : `${text}${key}`;
  return amountCents(next) > MAX_CLOSE_CENTS ? text : next;
}

/** A part as the tech types it: price for one, and how many. */
export interface PartDraft {
  name: string;
  eachCents: number;
  count: number;
  paidBy: MoneyParty;
}

export interface CloseForm {
  amountText: string;
  paymentMethod: PaymentMethod | null;
  paidTo: MoneyParty;
  /** The tech switched paid to themselves: a new method no longer changes it. */
  paidToByHand: boolean;
  parts: PartDraft[];
  /** Customer email as typed (B133); prefilled only on a job the tech created. */
  email: string;
}

export const emptyCloseForm = (): CloseForm => ({
  amountText: "",
  paymentMethod: null,
  paidTo: "tech",
  paidToByHand: false,
  parts: [],
  email: "",
});

/** The saved email the work view gives (null unless the tech created the job), as field text. */
export const emailFrom = (work: { customer: { email: string | null } }): string =>
  work.customer.email ?? "";

/** emailInvalid when typed text is not an email; empty is fine (the field is optional). */
export function emailProblem(text: string): "emailInvalid" | null {
  if (text.trim() === "") return null;
  return customerEmailSchema.safeParse(text).success ? null : "emailInvalid";
}

/** A done close can go on (or send) only with a method and no bad email: never a silent no-op. */
export const canGoOn = (form: CloseForm): boolean =>
  form.paymentMethod !== null && emailProblem(form.email) === null;

export function pickMethod(form: CloseForm, method: PaymentMethod): CloseForm {
  return {
    ...form,
    paymentMethod: method,
    paidTo: form.paidToByHand ? form.paidTo : defaultPaidTo(method),
  };
}

export type MethodGroup = "cash" | "card" | "other";

/** The group a method sits in on the screen: Check, Zelle and Venmo are under Other. */
export const groupOf = (method: PaymentMethod | null): MethodGroup | null =>
  method === "cash" || method === "card" ? method : method ? "other" : null;

/** Cash or Card is the method. Other clears Cash or Card until Check, Zelle or Venmo is picked. */
export function pickGroup(form: CloseForm, group: MethodGroup): CloseForm {
  if (group !== "other") return pickMethod(form, group);
  return groupOf(form.paymentMethod) === "other" ? form : { ...form, paymentMethod: null };
}

export const pickPaidTo = (form: CloseForm, paidTo: MoneyParty): CloseForm => ({
  ...form,
  paidTo,
  paidToByHand: true,
});

/** The contract caps one line's cost at the close limit: a bigger line is refused here. */
const lineFits = (part: PartDraft): boolean => part.eachCents * part.count <= MAX_CLOSE_CENTS;

export function addPart(parts: PartDraft[], part: PartDraft): PartDraft[] {
  if (parts.length >= MAX_PARTS || part.name.trim() === "" || part.eachCents <= 0) return parts;
  return lineFits(part) ? [...parts, part] : parts;
}

export const removePart = (parts: PartDraft[], index: number): PartDraft[] =>
  parts.filter((_, i) => i !== index);

export const changeCount = (parts: PartDraft[], index: number, by: number): PartDraft[] =>
  parts.map((part, i) => {
    if (i !== index) return part;
    const next = { ...part, count: Math.min(MAX_COUNT, Math.max(1, part.count + by)) };
    return lineFits(next) ? next : part;
  });

const lineCents = (part: PartDraft): number => part.eachCents * part.count;

export function partsTotals(parts: PartDraft[]) {
  const paidBy = (who: MoneyParty) =>
    parts.filter((part) => part.paidBy === who).reduce((sum, part) => sum + lineCents(part), 0);
  const techPaidCents = paidBy("tech");
  const businessPaidCents = paidBy("business");
  return {
    lines: parts.length,
    totalCents: techPaidCents + businessPaidCents,
    techPaidCents,
    businessPaidCents,
  };
}

/** F4: "Are you sure? The parts cost more than the job." The API checks it again. */
export const needsPartsConfirm = (amount: number, parts: PartDraft[]): boolean =>
  partsTotals(parts).totalCents > amount;

/** What the footer button does: the next step, the F4 question, or send. */
export function nextAction(
  mode: "done" | "canceled",
  step: number,
  amount: number,
  parts: PartDraft[],
): "next" | "confirm" | "send" {
  if (mode === "canceled") return "send";
  if (step < 3) return "next";
  return needsPartsConfirm(amount, parts) ? "confirm" : "send";
}

export type CloseChoice = { kind: "done"; form: CloseForm } | { kind: "canceled"; reason: string };

export type CloseBody = (typeof closeJob)["body"]["_input"];

/** The body for Close job, or null while something it needs is missing. */
export function closeBody(
  businessId: string,
  choice: CloseChoice,
  confirmPartsAboveAmount: boolean,
): CloseBody | null {
  if (choice.kind === "canceled") {
    const cancelReason = choice.reason.trim();
    return cancelReason ? { businessId, result: "customer_canceled", cancelReason } : null;
  }
  const { form } = choice;
  if (!form.paymentMethod || emailProblem(form.email)) return null;
  const email = customerEmailSchema.safeParse(form.email);
  return {
    businessId,
    result: "done",
    amountCents: amountCents(form.amountText),
    parts: form.parts.map((part) => ({
      name: part.name.trim(),
      quantity: part.count,
      costCents: lineCents(part),
      paidBy: part.paidBy,
    })),
    paymentMethod: form.paymentMethod,
    paidTo: form.paidTo,
    confirmPartsAboveAmount,
    ...(email.success ? { customerEmail: email.data } : {}),
  };
}

export interface SentClose {
  key: string;
  body: CloseBody;
}

/** Same body, same Idempotency-Key: a retry after a lost answer closes once. */
export function closeKey(prev: SentClose | null, body: CloseBody, newId: () => string): SentClose {
  const same = prev !== null && JSON.stringify(prev.body) === JSON.stringify(body);
  return { key: same ? prev.key : newId(), body };
}

/** A typed part price ("6.40") in cents, or null when it is not a price. */
export function priceCents(text: string): number | null {
  const clean = text.trim();
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(clean)) return null;
  const cents = amountCents(clean);
  return cents > 0 && cents <= MAX_CLOSE_CENTS ? cents : null;
}
