// The close form (F4): amount, payment method, paid to, parts and the body to send. The API
// splits the money; this only collects what the tech typed. Spec: 2026-12-14-1620-close-job-screens
// The parts, method, body and key rules moved down to @jovi/shared, for the web too (B321).
import {
  type Cents,
  type CloseBody,
  cleanLines,
  customerEmailSchema,
  doneCloseBody,
  MAX_CLOSE_CENTS,
  type MethodPick,
  type MoneyParty,
  needsPartsConfirm,
  oneLine,
  type PartDraft,
  pickMethod,
  taxOf,
  taxRateOfText,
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

/** The amount in the field as text without its sign: "$1,850.5" is "1850.5". What breaks it is dropped. */
export function typedAmount(typed: string): string {
  // Some phones have a comma on the number keys: with no point yet, the last one is the point.
  const text = typed.includes(".") ? typed : typed.replace(/,(\d{0,2})$/, ".$1");
  return [...text.replace(/[^\d.]/g, "")].reduce(
    (kept, key) => typeAmount(kept, key as AmountKey),
    "",
  );
}

/** One key of the amount. A key that would break the amount is ignored. */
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
  /** The price, before tax. */
  amountText: string;
  /** Until it is typed, the price told on the phone shows, also when that is read late. */
  amountTyped: boolean;
  /** Tax in percent as typed (B720); null: not touched, the job's or the business's rate shows. */
  taxText: string | null;
  /** Other is open and shows Check and Venmo. */
  other: boolean;
  parts: PartDraft[];
  /** Customer email as typed (B133); prefilled only on a job the tech created. */
  email: string;
}

export const emptyCloseForm = (): CloseForm => ({
  amountText: "",
  amountTyped: false,
  taxText: null,
  paymentMethod: null,
  paidTo: "tech",
  paidToByHand: false,
  other: false,
  parts: [],
  email: "",
});

/** Cents as they are typed: "95", or "95.50". */
const amountOf = (cents: number): string =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);

/** The form with the price told on the phone, until one is typed (as the web, B321). */
export const withQuote = (form: CloseForm, quotedPriceCents: number | null): CloseForm =>
  form.amountTyped || quotedPriceCents === null
    ? form
    : { ...form, amountText: amountOf(quotedPriceCents) };

export const isQuote = ({ amountText }: CloseForm, quotedPriceCents: number | null): boolean =>
  amountText !== "" && amountCents(amountText) === quotedPriceCents;

/** The saved email the work view gives (null unless the tech created the job), as field text. */
export const emailFrom = (work: { customer: { email: string | null } }): string =>
  work.customer.email ?? "";

/** emailInvalid when typed text is not an email; empty is fine (the field is optional). */
export function emailProblem(text: string): "emailInvalid" | null {
  if (text.trim() === "") return null;
  return customerEmailSchema.safeParse(text).success ? null : "emailInvalid";
}

export const taxInvalid = ({ taxText }: CloseForm): boolean =>
  taxRateOfText(taxText ?? "") === undefined;

/** Left out when there is none, as in a close saved before B720. */
const taxPart = ({ taxText }: CloseForm) => {
  const rate = taxRateOfText(taxText ?? "");
  return rate ? { taxBasisPoints: rate } : {};
};

/** The amount and the tax on it: what the customer pays. */
export const withTax = (cents: number, rate: number | null | undefined): number =>
  cents + taxOf(cents as Cents, rate);

export const customerPays = (form: CloseForm): number =>
  withTax(amountCents(form.amountText), taxPart(form).taxBasisPoints);

/** What the API splits, for the preview and the close. The method is picked. */
export const doneParts = (form: CloseForm) => ({
  amountCents: amountCents(form.amountText),
  parts: form.parts,
  paidTo: form.paidTo,
  ...taxPart(form),
});

/** A done close can send only with an amount, a method, a right tax and no bad email: never a silent no-op. */
export const canGoOn = (form: CloseForm): boolean =>
  form.amountText !== "" &&
  form.paymentMethod !== null &&
  !taxInvalid(form) &&
  emailProblem(form.email) === null;

/** How they paid, as the page asks it: Check and Venmo are under Other. */
export type How = "cash" | "card" | "zelle" | "other";

export const howOf = ({ other, paymentMethod }: CloseForm): How | null =>
  other ? "other" : (paymentMethod as Exclude<How, "other"> | null);

/** Other clears the method until Check or Venmo is picked. */
export function pickHow(form: CloseForm, how: How): CloseForm {
  if (how !== "other") return { ...pickMethod(form, how), other: false };
  return form.other ? form : { ...form, other: true, paymentMethod: null };
}

/** A part being typed, before it is added. */
export interface TypedPart {
  name: string;
  price: string;
  paidBy: MoneyParty;
}

export const noPart = (): TypedPart => ({ name: "", price: "", paidBy: "business" });

/** The name as it is added: one clean line, "" when nothing readable is typed (B552). */
export const partName = (part: TypedPart): string => oneLine(part.name);

export const isPartTyped = (part: TypedPart): boolean =>
  partName(part) !== "" || oneLine(part.price) !== "";

/** What Close job does: a part that is typed but not added first, then the F4 question, then send. */
export function nextAction(form: CloseForm, part: TypedPart): "part_waits" | "confirm" | "send" {
  if (isPartTyped(part)) return "part_waits";
  return needsPartsConfirm(amountCents(form.amountText), form.parts) ? "confirm" : "send";
}

export type CloseChoice = { kind: "done"; form: CloseForm } | { kind: "canceled"; reason: string };

/**
 * The tech the job was seen for: the person signed in (B572), or the one an owner closes for (B522): the API refuses the close when the
 * job is someone else's by then. Null is signed out only, and leaves the field out.
 */
export const ownId = (userId: string | null) => (userId === null ? {} : { techId: userId });

/** The body for Close job, or null while something it needs is missing. */
export function closeBody(
  businessId: string,
  choice: CloseChoice,
  confirmPartsAboveAmount: boolean,
  userId: string | null,
): CloseBody | null {
  if (choice.kind === "canceled") {
    const cancelReason = cleanLines(choice.reason);
    return cancelReason
      ? { businessId, result: "customer_canceled", cancelReason, ...ownId(userId) }
      : null;
  }
  const { form } = choice;
  if (!form.paymentMethod || taxInvalid(form) || emailProblem(form.email)) return null;
  const email = customerEmailSchema.safeParse(form.email);
  const { paymentMethod } = form;
  const done = { businessId, paymentMethod, ...doneParts(form), ...ownId(userId) };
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
