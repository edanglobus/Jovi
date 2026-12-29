// Closing the job on the page of its link (B656): the form, the check of what they keep, and the money
// that is left to read once it is closed.
// Layout from design/v4/job-by-link (page-4, 5, 6); words not in a picture are ours.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b656.md ("Pages")
import {
  type Cents,
  formatMoney,
  jobLinkCloseFormSchema,
  type MoneyParty,
  moneyParties,
  type PaymentMethod,
  paidCents,
  paymentMethodWords,
  taxRateOfText,
  taxRateText,
} from "@jovi/shared";
import { look } from "../../../../platform/customer-look";
import { escapeHtml } from "../../../../platform/html";
import {
  type CloseAsk,
  type CloseCheck,
  keepsTypedTax,
  startTax,
} from "../../application/job-link-close";
import { startOf } from "../../application/link-message";
import type { ClosedMoney, HeldJob } from "../../application/ports";
import type { ShownJob } from "./job-link-details.html";
import {
  type Business,
  backLink,
  barPage,
  firstName,
  type Head,
  icons,
  p,
  reach,
  signature,
} from "./job-link-shell.html";

export const closeFields = jobLinkCloseFormSchema.keyof().options;
export type CloseField = (typeof closeFields)[number];
/** As typed; blank is nothing typed or picked. */
export type TypedClose = Record<CloseField, string>;

// Every word the three pages show (English, US pilot).
const text = {
  back: "Job",
  title: "Close the job",
  paid: "Customer paid",
  priceBeforeTax: "Price before tax",
  tax: "Tax",
  taxOnTop: "Added on top of the price",
  how: "How",
  who: "Who has the money?",
  party: {
    tech: () => "I have it",
    business: (b: Business) => `${b.name} has it`,
  } satisfies Record<MoneyParty, (b: Business) => string>,
  parts: "Parts you paid for",
  partsWhy: "You get this back first. Leave it empty if you bought nothing.",
  see: "See what you keep",
  wrong: {
    amount: "Type what the customer paid, like 150.00.",
    tax: "Use 0 to 100, like 8.25.",
    method: "Pick how they paid.",
    paid_to: "Pick who has the money.",
    parts: "Type the cost, like 12.00.",
  },
  wrongPrice: "Type the price before tax, like 150.00.",
  change: "Change",
  right: "Is this right?",
  changed: "Something changed. Check the numbers again.",
  partsAbove: "The parts cost more than the job.",
  youKeep: "You keep",
  youGive: (b: Business) => `You give ${b.name}`,
  givesYou: (b: Business) => `${b.name} gives you`,
  paidBy: {
    cash: "in cash",
    card: "by card",
    zelle: "with Zelle",
    check: "by check",
    venmo: "with Venmo",
  } satisfies Record<PaymentMethod, string>,
  price: "Price",
  partsBack: "Your parts back",
  left: "Left to share",
  yourCut: (percent: number) => `Your ${percent}%`,
  onlyThey: (b: Business) => `Only ${b.name} can change it after you close.`,
  close: "Close job",
  closeAnyway: "Close anyway",
  closed: (time: string) => `Job closed, ${time}`,
  niceWork: (name: string | null) => `Nice work${name ? `, ${name}` : ""}. You keep`,
  gone: (b: Business) =>
    `The customer’s details are gone from this page. Something wrong? ${reach(b)} ${b.name}.`,
};

/** A list that misses a payment method is a type error. */
const everyMethod = <const List extends readonly PaymentMethod[]>(
  list: PaymentMethod extends List[number] ? List : never,
): readonly PaymentMethod[] => list;

/** In the order of the picture, not of the shared list. */
const methodOrder = everyMethod(["cash", "card", "zelle", "check", "venmo"]);

// Amounts and words stay whole: an amount with no room beside the longest word goes under it.
const style = [
  ".form{display:grid;gap:.75rem}.form .card{display:grid;gap:1.125rem}.form .card>div{min-width:0}",
  `.form label,.ask{font-size:.9375rem;font-weight:500;color:${look.words}}.form .muted{font-size:.9375rem;line-height:1.4;margin-top:.5rem}.form .error{margin-top:.5rem}`,
  ".form input{margin-top:.5rem;font-size:1.0625rem;font-weight:400;letter-spacing:normal;height:3rem}.form input.big{font-size:1.75rem;font-weight:600;height:3.75rem}.form input::placeholder{color:#6F7682;font-weight:400;opacity:1}",
  `.switch{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.125rem;margin-top:.5rem;padding:.1875rem;background:${look.ground};border:1px solid ${look.line};border-radius:.875rem}.switch.two{grid-template-columns:minmax(0,2fr) minmax(0,3fr)}`,
  "[aria-invalid] .switch{border-color:#B42318}",
  ".switch label{position:relative;display:grid;cursor:pointer}.switch span{display:flex;align-items:center;justify-content:center;min-height:2.75rem;padding:.25rem;border-radius:.6875rem;text-align:center;line-height:1.25;overflow-wrap:break-word}",
  ".form .switch input{position:absolute;inset:0;width:100%;height:100%;margin:0;appearance:none;border:0;background:none;box-shadow:none;cursor:pointer}",
  `.switch input:checked+span{background:#fff;color:${look.ink};font-weight:600;box-shadow:0 1px 3px ${look.ink}40}.switch input:focus-visible+span{outline:3px solid #155EEF;outline-offset:1px}`,
  "button.back{width:auto;padding:0;font-weight:400;background:none;border-radius:.25rem}",
  `.sum{margin:0;padding:.25rem 1.25rem}.sum div{display:flex;flex-wrap:wrap;align-items:center;gap:.125rem .75rem;padding:.75rem 0}.sum div+div{border-top:1px solid ${look.line}}`,
  `.sum dt{flex:1 1 min-content;min-width:0;overflow-wrap:break-word;color:${look.quiet}}.sum dd{flex:none;margin:0 0 0 auto;font-weight:500}`,
  `.keeps{padding:0 1.25rem}.keeps dt{font-size:1.125rem;color:${look.ink}}.keeps dd{font-size:1.625rem;font-weight:600;letter-spacing:-.01em}.keeps div:first-child dd{color:#0B7A55}`,
  ".alert{padding:.875rem 1rem;border-radius:1rem;background:#FEF3F2;color:#B42318;font-weight:500;line-height:1.4}",
  ".closed{padding:0;border-color:#BFE5D5}.closed .top{background:#E6F4EE}.closed .when{display:flex;align-items:center;gap:.5rem;color:#0B7A55;font-weight:600}",
  ".closed h1{margin:.75rem 0 0;font-size:1.125rem;font-weight:500;line-height:1.3;letter-spacing:0}.closed h1 b{display:block;font-size:2.875rem;font-weight:600;line-height:1.15;letter-spacing:-.02em}",
  ".closed .sum{margin:0 1.25rem;padding:.25rem 0;border-top:2px dashed #BFE5D5}.gone{padding:0 .5rem;line-height:1.4;font-size:.9375rem}",
  // Close job stands where See what you keep was: the second tap of a double tap must not close the job
  // with the numbers unread. Nothing moves, so it is there with reduced motion too.
  ".wait{animation:wait .6s}@keyframes wait{from,to{pointer-events:none}}",
  // "Venmo" and "$100,000.00" stay whole on the smallest phone.
  "@media(max-width:22.5rem){.form .card{padding:1rem}.form .switch label{font-size:.8125rem}.keeps dd{font-size:1.375rem}.closed h1 b{font-size:2.375rem}}",
].join("");

const field = (name: string, value: string) =>
  `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`;

/** The form as it opens. Nothing is picked: a picked one would be sent by mistake, and this is money. */
const untyped = (job: HeldJob): TypedClose => ({
  amount: "",
  method: "",
  paid_to: "",
  parts: "",
  ...taxOfJob(job),
});
const taxOfJob = (job: HeldJob) => {
  const rate = startTax(job);
  return { tax: taxRateText(rate), start_tax: rate === null ? "" : String(rate) };
};
/** The tax of the check: typed, or the job's. */
function withTax(typed: TypedClose, job: HeldJob): TypedClose {
  const start = jobLinkCloseFormSchema.shape.start_tax.parse(typed.start_tax);
  const isKept = keepsTypedTax(taxRateOfText(typed.tax), start, job);
  return { ...typed, ...(isKept ? { start_tax: String(start ?? "") } : taxOfJob(job)) };
}

/** What a field needs to show its error. The first wrong one has the focus. */
interface Errors {
  of: (name: keyof typeof text.wrong) => { line: string; ids: string; mark: string; focus: string };
}
function errorsOf(wrong: ReadonlySet<CloseField>, hasTax: boolean): Errors {
  const words = hasTax ? { ...text.wrong, amount: text.wrongPrice } : text.wrong;
  const [first] = (["amount", "tax", "method", "paid_to", "parts"] as const).filter((name) =>
    wrong.has(name),
  );
  return {
    of: (name) =>
      wrong.has(name)
        ? {
            line: `<p class="error" id="${name}-error"${name === first ? ' role="alert"' : ""}>${words[name]}</p>`,
            ids: `${name}-error`,
            mark: ' aria-invalid="true"',
            focus: name === first ? " autofocus" : "",
          }
        : { line: "", ids: "", mark: "", focus: "" },
  };
}

const describedBy = (...ids: string[]) => {
  const all = ids.filter(Boolean).join(" ");
  return all ? ` aria-describedby="${all}"` : "";
};

interface TextField {
  name: "amount" | "tax" | "parts";
  label: string;
  value: string;
  why?: string;
  placeholder: string;
  more?: string;
}
// No autocomplete="off": with it, Back from the check would empty the field.
function textField({ name, label, value, why, placeholder, more = "" }: TextField, errors: Errors) {
  const error = errors.of(name);
  return [
    `<div><label for="${name}">${label}</label>`,
    `<input id="${name}" name="${name}" type="text" inputmode="decimal" placeholder="${placeholder}" value="${escapeHtml(value)}"${more}${describedBy(error.ids, why ? `${name}-why` : "")}${error.mark}${error.focus}>`,
    error.line,
    why ? `<p class="muted" id="${name}-why">${why}</p>` : "",
    "</div>",
  ].join("");
}

interface Switch {
  name: "method" | "paid_to";
  label: string;
  value: string;
  options: { value: string; words: string }[];
  kind?: string;
}
function switchField({ name, label, value, options, kind = "" }: Switch, errors: Errors) {
  const error = errors.of(name);
  const radio = (option: Switch["options"][number], place: number) =>
    `<label><input type="radio" name="${name}" value="${option.value}" required${option.value === value ? " checked" : ""}${place === 0 ? error.focus : ""}><span>${escapeHtml(option.words)}</span></label>`;
  return [
    `<div role="radiogroup" aria-labelledby="${name}-label"${describedBy(error.ids)}${error.mark}>`,
    `<p class="ask" id="${name}-label">${label}</p><div class="switch ${kind}">${options.map(radio).join("")}</div>`,
    error.line,
    "</div>",
  ].join("");
}

/** `path` is the path of the link. `typed` comes back after an error or Change. */
export function closeFormHtml(
  shown: ShownJob,
  path: string,
  typed?: TypedClose,
  wrong: ReadonlySet<CloseField> = new Set(),
): string {
  const { business, job } = shown;
  const form = typed ? withTax(typed, job) : untyped(job);
  const hasTax = wrong.has("tax") || form.tax !== "" || form.start_tax !== "";
  const errors = errorsOf(wrong, hasTax);
  const amount = textField(
    {
      name: "amount",
      label: hasTax ? text.priceBeforeTax : text.paid,
      value: form.amount,
      placeholder: "$0.00",
      more: ' class="big" required',
    },
    errors,
  );
  const tax = hasTax
    ? textField(
        { name: "tax", label: text.tax, value: form.tax, why: text.taxOnTop, placeholder: "0%" },
        errors,
      ) + field("start_tax", form.start_tax)
    : "";
  const method = switchField(
    {
      name: "method",
      label: text.how,
      value: form.method,
      options: methodOrder.map((value) => ({ value, words: paymentMethodWords[value] })),
    },
    errors,
  );
  const payer = switchField(
    {
      name: "paid_to",
      label: text.who,
      value: form.paid_to,
      options: moneyParties.map((value) => ({ value, words: text.party[value](business) })),
      kind: "two",
    },
    errors,
  );
  const parts = textField(
    {
      name: "parts",
      label: text.parts,
      value: form.parts,
      why: text.partsWhy,
      placeholder: "$0.00",
    },
    errors,
  );
  return barPage(
    shown,
    [
      backLink(path, text.back),
      `<div class="why"><h1>${text.title}</h1></div>`,
      `<form class="form" id="close" method="post" action="${path}/close/check">`,
      `<div class="card">${amount}${tax}${method}${payer}</div><div class="card">${parts}</div></form>`,
    ],
    `<button type="submit" form="close">${icons.arrowRight}${text.see}</button>`,
    style,
  );
}

type Row = [label: string, value: string];
const rowsHtml = (rows: Row[], kind: string) =>
  `<dl class="sum ${kind}">${rows.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>`;

/** Who gives whom. Never an amount below zero. */
const giveRow = (business: Business, moveCents: Cents): Row => [
  moveCents > 0 ? text.givesYou(business) : text.youGive(business),
  formatMoney(Math.abs(moveCents) as Cents),
];
const paidRow = (cents: Cents, method: PaymentMethod): Row => [
  text.paid,
  `${formatMoney(cents)} ${text.paidBy[method]}`,
];
const rowIf = (label: string, cents: Cents): Row[] => (cents ? [[label, formatMoney(cents)]] : []);

export interface ShownCheck {
  check: CloseCheck;
  ask: CloseAsk | null;
  /** Goes with both buttons, as typed: amounts never stand in an address. */
  typed: TypedClose;
}

/** The numbers go back with Close job, so nothing else than what they saw is saved. */
function hiddenFields({ check, typed }: ShownCheck) {
  const seen = {
    seen_percent: check.percent,
    seen_total: check.totalCents,
    seen_keep: check.keepCents,
    seen_move: check.moveCents,
  };
  return [
    ...closeFields.map((name) => field(name, typed[name])),
    ...Object.entries(seen).map(([name, value]) => field(name, String(value))),
    check.needsConfirm ? field("confirm_parts", "1") : "",
  ].join("");
}

export function checkHtml(shown: ShownJob, path: string, checked: ShownCheck): string {
  const { business } = shown;
  const { check, ask, typed } = checked;
  const priceCents = (check.totalCents - check.taxCents) as Cents;
  const rows: Row[] = [
    paidRow(check.totalCents, typed.method as PaymentMethod),
    ...(check.taxCents ? [[text.price, formatMoney(priceCents)] satisfies Row] : []),
    ...rowIf(text.tax, check.taxCents),
    ...rowIf(text.partsBack, check.partsCents),
    [text.left, formatMoney(check.leftCents)],
    [text.yourCut(check.percent), formatMoney(check.cutCents)],
  ];
  const parts = [
    `<button type="submit" class="back" form="close" formaction="${path}/close/check" name="change" value="1">${icons.chevronLeft}${text.change}</button>`,
    ask === "changed" ? `<p class="alert" role="alert">${text.changed}</p>` : "",
    `<div class="why"><h1>${text.right}</h1></div>`,
    check.needsConfirm ? `<p class="alert">${text.partsAbove}</p>` : "",
    rowsHtml(
      [[text.youKeep, formatMoney(check.keepCents)], giveRow(business, check.moveCents)],
      "card keeps",
    ),
    rowsHtml(rows, "card"),
    p(text.onlyThey(business), "note"),
    `<form id="close" method="post" action="${path}/close" hidden>${hiddenFields(checked)}</form>`,
  ];
  const words = check.needsConfirm ? text.closeAnyway : text.close;
  const bar = `<button type="submit" class="wait" form="close">${icons.check}${words}</button>`;
  return barPage(shown, parts, bar, style);
}

/** The time only, on the day it was closed; both in the business's time. */
function closedTime({ closedAt, timeZone }: ClosedMoney, now: Date) {
  const at = startOf({ startsAt: new Date(closedAt), timeZone }, now);
  if (!at) return "";
  return at.near === "today" ? at.time : `${at.date}, ${at.time}`;
}

/** The money, and nothing of the customer. */
export function closedHtml(head: Head, money: ClosedMoney, now: Date): string {
  const { business } = head;
  const total = paidCents(money) ?? money.amountCents;
  const rows = [
    giveRow(business, money.balanceChangeCents),
    paidRow(total, money.paymentMethod),
    ...rowIf(text.tax, money.taxCents),
    ...rowIf(text.partsBack, money.techPartsCents),
  ];
  const parts = [
    `<div class="card closed"><div class="top"><p class="when">${icons.circleCheck}${escapeHtml(text.closed(closedTime(money, now)))}</p>`,
    `<h1>${escapeHtml(text.niceWork(firstName(money.name)))} <b>${formatMoney(money.techShareCents)}</b></h1></div>`,
    `${rowsHtml(rows, "")}</div>`,
    p(text.gone(business), "muted gone"),
    signature,
  ];
  return barPage(head, parts, "", style);
}
