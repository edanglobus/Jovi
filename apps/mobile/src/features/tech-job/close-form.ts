// The close form (F4): number pad, payment method, paid to, parts and the body to send. The API
// splits the money; this only collects what the tech typed. Spec: 2026-12-14-1620-close-job-screens
// The parts, method, body and key rules moved down to @jovi/shared, for the web too (B321).
import {
  type CloseBody,
  cleanLines,
  customerEmailSchema,
  doneCloseBody,
  MAX_CLOSE_CENTS,
  type MethodPick,
  needsPartsConfirm,
  type PartDraft,
  type PaymentMethod,
  pickMethod,
} from "@jovi/shared";

export {
  addPart,
  type CloseBody,
  changeCount,
  closeKey,
  needsPartsConfirm,
  type PartDraft,
  partsTotals,
  pickMethod,
  pickPaidTo,
  removePart,
  type SentClose,
} from "@jovi/shared";

export type AmountKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "." | "delete";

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

export interface CloseForm extends MethodPick {
  amountText: string;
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

export type MethodGroup = "cash" | "card" | "other";

/** The group a method sits in on the screen: Check, Zelle and Venmo are under Other. */
export const groupOf = (method: PaymentMethod | null): MethodGroup | null =>
  method === "cash" || method === "card" ? method : method ? "other" : null;

/** Cash or Card is the method. Other clears Cash or Card until Check, Zelle or Venmo is picked. */
export function pickGroup(form: CloseForm, group: MethodGroup): CloseForm {
  if (group !== "other") return pickMethod(form, group);
  return groupOf(form.paymentMethod) === "other" ? form : { ...form, paymentMethod: null };
}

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

/** The body for Close job, or null while something it needs is missing. */
export function closeBody(
  businessId: string,
  choice: CloseChoice,
  confirmPartsAboveAmount: boolean,
): CloseBody | null {
  if (choice.kind === "canceled") {
    const cancelReason = cleanLines(choice.reason);
    return cancelReason ? { businessId, result: "customer_canceled", cancelReason } : null;
  }
  const { form } = choice;
  if (!form.paymentMethod || emailProblem(form.email)) return null;
  const email = customerEmailSchema.safeParse(form.email);
  const { parts, paymentMethod, paidTo } = form;
  const done = {
    businessId,
    amountCents: amountCents(form.amountText),
    parts,
    paymentMethod,
    paidTo,
  };
  return {
    ...doneCloseBody(done, confirmPartsAboveAmount),
    ...(email.success ? { customerEmail: email.data } : {}),
  };
}

/** A typed part price ("6.40") in cents, or null when it is not a price. */
export function priceCents(text: string): number | null {
  const clean = text.trim();
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(clean)) return null;
  const cents = amountCents(clean);
  return cents > 0 && cents <= MAX_CLOSE_CENTS ? cents : null;
}
