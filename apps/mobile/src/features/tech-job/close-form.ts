// The close form (F4): amount, payment method, paid to, parts and the body to send. The API
// splits the money; this only collects what the tech typed. Spec: 2026-12-14-1620-close-job-screens
// The parts, method, body and key rules moved down to @jovi/shared, for the web too (B321).
import {
  typedCents as amountCents,
  type Cents,
  type CloseBody,
  type ClosePlan,
  centsAsTyped,
  chargedCents,
  cleanLines,
  customerEmailSchema,
  MAX_CLOSE_CENTS,
  type MethodPick,
  type MoneyParty,
  needsOwnPrice,
  needsPartsConfirm,
  oneLine,
  type PartDraft,
  type PaymentMethod,
  pickMethod,
  closeBody as sharedCloseBody,
  taxOf,
  taxRateOfText,
} from "@jovi/shared";

export {
  type AmountKey,
  addPart,
  type CloseBody,
  changeCount,
  closeKey,
  needsPartsConfirm,
  type PartDraft,
  type PaymentMethod,
  partsTotals,
  pickMethod,
  pickPaidTo,
  removePart,
  type SentClose,
  typeAmount,
  typedAmount,
  typedCents as amountCents,
} from "@jovi/shared";

export interface CloseForm extends MethodPick {
  /** The price, before tax. */
  amountText: string;
  /** The service fee as typed (B1010); empty: none. */
  feeText: string;
  /** Until it is typed, the price told on the phone shows, also when that is read late. */
  amountTyped: boolean;
  /** Tax in percent as typed (B720); null: not touched, the job's or the business's rate shows. */
  taxText: string | null;
  /** The customer pays later (B933): no way they paid, and maybe no price yet. */
  notPaid: boolean;
  /** Other is open and shows Check and Venmo. */
  other: boolean;
  parts: PartDraft[];
  /** Customer email as typed (B133); prefilled only on a job the tech created. */
  email: string;
  /** For whoever goes there next, as typed (B866). The customer never sees it. */
  nextTime: string;
}

export const emptyCloseForm = (): CloseForm => ({
  amountText: "",
  feeText: "",
  amountTyped: false,
  taxText: null,
  paymentMethod: null,
  paidTo: "tech",
  paidToByHand: false,
  notPaid: false,
  other: false,
  parts: [],
  email: "",
  nextTime: "",
});

/** The form with the price told on the phone, until one is typed (as the web, B321). */
export const withQuote = (form: CloseForm, quotedPriceCents: number | null): CloseForm =>
  form.amountTyped || quotedPriceCents === null
    ? form
    : { ...form, amountText: centsAsTyped(quotedPriceCents) };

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

/** What stands beside the job's price for the customer (B1010). */
export const extrasOf = ({ feeText, parts }: CloseForm) => ({
  serviceFeeCents: amountCents(feeText),
  parts,
});

/** The price, the fee and the parts with a price of their own, before tax; null: not paid, and nothing typed yet. */
const chargedOf = (form: CloseForm): number | null =>
  chargedCents(
    form.notPaid && form.amountText === "" ? null : amountCents(form.amountText),
    extrasOf(form),
  );

/** Not paid, with a fee or a part's price, and no price of the job itself. */
export const priceMissing = (form: CloseForm): boolean =>
  needsOwnPrice({ amount: form.amountText, notPaid: form.notPaid }, extrasOf(form));

export const customerPays = (form: CloseForm): number =>
  withTax(chargedOf(form) ?? 0, taxPart(form).taxBasisPoints);

/** What the API splits, for the preview and the close. The method is picked. */
export const doneParts = (form: CloseForm) => ({
  amountCents: chargedOf(form) ?? 0,
  serviceFeeCents: amountCents(form.feeText),
  parts: form.parts,
  paidTo: form.paidTo,
  ...taxPart(form),
});

/** A close can send only with an amount and a method, or as not paid, a right tax and no bad email: never a silent no-op. */
export const canGoOn = (form: CloseForm): boolean =>
  (form.notPaid || (form.amountText !== "" && form.paymentMethod !== null)) &&
  !priceMissing(form) &&
  !taxInvalid(form) &&
  emailProblem(form.email) === null;

/** How they paid, as the page asks it: Check and Venmo are under Other. */
export type How = "cash" | "card" | "zelle" | "other";

export const howOf = ({ other, paymentMethod }: CloseForm): How | null =>
  other ? "other" : (paymentMethod as Exclude<How, "other"> | null);

/** Other clears the method until Check or Venmo is picked. Any answer means they paid. */
export function pickHow(form: CloseForm, how: How): CloseForm {
  if (how !== "other") return { ...pickMethod(form, how), other: false, notPaid: false };
  return form.other ? form : { ...form, other: true, notPaid: false, paymentMethod: null };
}

/** Not paid yet clears how they paid, as nobody did. */
export const pickNotPaid = (form: CloseForm, notPaid: boolean): CloseForm => ({
  ...form,
  notPaid,
  ...(notPaid && { other: false, paymentMethod: null }),
});

/** The one answer of the question sheet, as the full form would hold it if it opens after all. */
export const answeredWith = (form: CloseForm, method: PaymentMethod): CloseForm => ({
  ...pickMethod(form, method),
  notPaid: false,
  other: method === "check" || method === "venmo",
});

/** A part being typed, before it is added. */
export interface TypedPart {
  name: string;
  /** What one cost. */
  price: string;
  /** What the customer pays for one (B1010); empty: it is inside the job's price. */
  customerPrice: string;
  paidBy: MoneyParty;
}

export const noPart = (): TypedPart => ({
  name: "",
  price: "",
  customerPrice: "",
  paidBy: "business",
});

/** The name as it is added: one clean line, "" when nothing readable is typed (B552). */
export const partName = (part: TypedPart): string => oneLine(part.name);

export const isPartTyped = (part: TypedPart): boolean =>
  partName(part) !== "" || oneLine(part.price) !== "" || oneLine(part.customerPrice) !== "";

/** What the customer pays for one, in cents: undefined when left empty, null when it is not a price. */
export const customerEach = ({ customerPrice }: TypedPart): number | null | undefined =>
  customerPrice.trim() === "" ? undefined : priceCents(customerPrice);

/** What Close job does: a part that is typed but not added first, then the F4 question, then send. */
export function nextAction(form: CloseForm, part: TypedPart): "part_waits" | "confirm" | "send" {
  if (isPartTyped(part)) return "part_waits";
  return needsPartsConfirm(chargedOf(form), form.parts) ? "confirm" : "send";
}

export type CloseChoice = { kind: "done"; form: CloseForm } | { kind: "canceled"; reason: string };

/**
 * The tech the job was seen for: the person signed in (B572), or the one an owner closes for (B522): the API refuses the close when the
 * job is someone else's by then. Null is signed out only, and leaves the field out.
 */
export const ownId = (userId: string | null) => (userId === null ? {} : { techId: userId });

/** Null while how they paid is missing, or the tax can't be read. */
function planOf(businessId: string, form: CloseForm, userId: string | null): ClosePlan | null {
  if (taxInvalid(form)) return null;
  const { parts, paymentMethod, notPaid, nextTime: nextTimeNote } = form;
  const all = { businessId, ...ownId(userId), nextTimeNote };
  if (notPaid) {
    return {
      ...all,
      amountCents: chargedOf(form),
      serviceFeeCents: amountCents(form.feeText),
      parts,
      paymentMethod: null,
      ...taxPart(form),
    };
  }
  return paymentMethod && { ...all, paymentMethod, ...doneParts(form) };
}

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
  const close = planOf(businessId, form, userId);
  if (!close || emailProblem(form.email)) return null;
  const email = customerEmailSchema.safeParse(form.email);
  return {
    ...sharedCloseBody(close, confirmPartsAboveAmount),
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
