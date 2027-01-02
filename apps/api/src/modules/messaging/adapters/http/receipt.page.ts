// The receipt page (B126): GET /r/{token}, tiny HTML, no login, read only, outside /v1. Same
// headers and look as the unsubscribe pages; layout from the approved design
// (design/v4/servlex-look/10-log-in-and-customer-pages.webp). The token is
// never logged: the access log keeps the route pattern only. With a logo (B148) the image takes
// the initials badge's place; it loads from the logo link, which redirects to Storage.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email, 2026-12-21-0730-business-logo,
// 2026-12-28-1400-servlex-look (B918)
import {
  type Cents,
  formatMoney,
  type PaymentMethod,
  pageTokenSchema,
  showReceipt,
  taxPercentText,
} from "@jovi/shared";
import type { Hono } from "hono";
import { look } from "../../../../platform/customer-look";
import { escapeHtml } from "../../../../platform/html";
import {
  type AppEnv,
  answerPage,
  businessHeader,
  htmlPage,
  messageBody,
  orDownPage,
  sentWith,
  toHonoPath,
} from "../../../../platform/http";
import type { ErrorReporter } from "../../../../platform/monitoring";
import { paidLines, type ReceiptPage } from "../../application/receipt";

export interface ReceiptPageDeps {
  receiptPage: (token: string) => Promise<ReceiptPage>;
  /** Origins logo images load from (the logo link, then Storage); empty when there is no logo. */
  logoImageSources: () => string[];
  errorReporter: ErrorReporter;
}

type Found = Extract<ReceiptPage, { outcome: "found" }>;

// Every word the page shows (English, US pilot).
const text = {
  title: (number: number) => `Receipt R-${number}`,
  heading: (number: number, customer: string | null) =>
    customer ? `Receipt R-${number} for ${customer}` : `Receipt R-${number}`,
  paid: (method: PaymentMethod, at: string) => `${text.method[method]}, ${at}`,
  tax: (rate: string) => `Tax ${rate}`,
  total: "Total paid",
  address: "Address",
  notRight: "Something not right?",
  callUs: "Call us, we'll fix it",
  call: "Call",
  method: {
    cash: "Paid in cash",
    card: "Paid by card",
    check: "Paid by check",
    zelle: "Paid by Zelle",
    venmo: "Paid by Venmo",
  } satisfies Record<PaymentMethod, string>,
  expiredTitle: "This link has expired",
  expired: "Call the business for a copy of your receipt.",
  badTitle: "This link does not work",
  bad: "Open the link from the latest email, or call the business.",
  downTitle: "Try again in a minute",
  down: "We could not load this receipt right now.",
};

const style = [
  ".ask{font-weight:600}.fact>:first-child{flex:none}.fact>:last-child{flex:0 1 auto;min-width:0;text-align:end}",
  `.call{display:flex;align-items:center;min-height:2.75rem;padding:0 1.125rem;border-radius:999px;background:${look.ground};color:${look.ink};font-weight:600;text-decoration:none}`,
].join("");

/** "Maria G." for "Maria Garcia": first word and the last word's initial; null when none. */
export const shortName = (name: string | null) => {
  const words = (name ?? "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const first = words[0] as string;
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return last ? `${first} ${last[0]?.toUpperCase()}.` : first;
};

/** "Dec 17, 3:04 PM" in the business's time zone. */
const paidAt = (at: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(new Date(at))
    .replace(/\s/g, " ");

/** Both sides are HTML. */
const row = (left: string, right: string, kind = "") =>
  `<div class="row ${kind}"><div>${left}</div><div>${right}</div></div>`;

/** A quiet label with its value; nothing without one. */
const factRow = (label: string, value: string | null) =>
  value ? row(`<span class="muted">${label}</span>`, escapeHtml(value), "fact") : "";

function rowsHtml(facts: Found) {
  const { taxCents, amountCents } = facts;
  const tax = row(
    `<span class="muted">${text.tax(taxPercentText(facts.taxBasisPoints))}</span>`,
    formatMoney(taxCents),
  );
  const total = row(text.total, formatMoney((amountCents + taxCents) as Cents), "total");
  return [
    ...paidLines(facts).map(({ label, value }) => row(escapeHtml(label), value)),
    ...(taxCents === 0 ? [] : [tax]),
    // One line and no tax: the total would say the number above once more.
    ...(taxCents === 0 && facts.lines === null ? [] : [total]),
    factRow(text.address, facts.address),
  ].join("");
}

const callCard = (phone: string) =>
  `<div class="card">${row(
    `<div class="ask">${text.notRight}</div><div class="muted small">${text.callUs}</div>`,
    `<a class="call" href="tel:${escapeHtml(phone)}">${text.call}</a>`,
  )}</div>`;

function receiptHtml(facts: Found) {
  const { business, number } = facts;
  const total = formatMoney((facts.amountCents + facts.taxCents) as Cents);
  const paid = text.paid(facts.paymentMethod, paidAt(facts.closedAt, facts.timeZone));
  const body = [
    "<main>",
    businessHeader(business, facts.logoUrl),
    `<div class="card head"><h1>${escapeHtml(text.heading(number, shortName(facts.customerName)))}</h1>`,
    `<div class="sum">${total}</div><p class="paid">${escapeHtml(paid)}</p></div>`,
    `<div class="card">${rowsHtml(facts)}</div>`,
    business.phone ? callCard(business.phone) : "",
    "</main>",
    sentWith,
  ].join("");
  return htmlPage(text.title(number), body, style);
}

const messagePage = (title: string, ...rest: [string, Parameters<typeof messageBody>[2]?]) =>
  htmlPage(title, messageBody(title, ...rest));

export function mountReceiptPage(app: Hono<AppEnv>, deps: ReceiptPageDeps) {
  app.get(toHonoPath(showReceipt.path), async (c) => {
    // The link token checked at the edge (input-and-data standard): a bad one costs no query.
    const parsed = pageTokenSchema.safeParse(c.req.param("token"));
    if (!parsed.success) return answerPage(c, 404, messagePage(text.badTitle, text.bad));
    return orDownPage(
      c,
      { name: "receipt page", errorReporter: deps.errorReporter },
      async () => {
        const facts = await deps.receiptPage(parsed.data);
        if (facts.outcome === "not_found")
          return answerPage(c, 404, messagePage(text.badTitle, text.bad));
        const images = facts.logoUrl ? deps.logoImageSources() : [];
        if (facts.outcome === "expired")
          return answerPage(c, 410, messagePage(text.expiredTitle, text.expired, facts), {
            images,
          });
        return answerPage(c, 200, receiptHtml(facts), { images });
      },
      () => answerPage(c, 503, messagePage(text.downTitle, text.down)),
    );
  });
}
