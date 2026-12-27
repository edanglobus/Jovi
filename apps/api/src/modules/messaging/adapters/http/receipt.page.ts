// The receipt page (B126): GET /r/{token}, tiny HTML, no login, read only, outside /v1. Same
// headers and look as the unsubscribe pages; layout from the approved design
// (design/mobile/new-customer-pages-sms-mobile-web/customer-receipt-page-paid.png). The token is
// never logged: the access log keeps the route pattern only. With a logo (B148) the image takes
// the initials badge's place; it loads from the logo link, which redirects to Storage.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email, 2026-12-21-0730-business-logo
import {
  type Cents,
  formatMoney,
  type PaymentMethod,
  pageTokenSchema,
  showReceipt,
  taxPercentText,
} from "@jovi/shared";
import type { Hono } from "hono";
import { escapeHtml } from "../../../../platform/html";
import {
  type AppEnv,
  answerPage,
  businessHeader,
  htmlPage,
  messageBody,
  orDownPage,
  poweredBy,
  toHonoPath,
} from "../../../../platform/http";
import type { ErrorReporter } from "../../../../platform/monitoring";
import type { ReceiptPage } from "../../application/receipt";

export interface ReceiptPageDeps {
  receiptPage: (token: string) => Promise<ReceiptPage>;
  /** Origins logo images load from (the logo link, then Storage); empty when there is no logo. */
  logoImageSources: () => string[];
  errorReporter: ErrorReporter;
}

// Every word the page shows (English, US pilot).
const text = {
  title: (number: number) => `Receipt R-${number}`,
  paid: (at: string) => `Paid · ${at}`,
  tax: (rate: string) => `Tax ${rate}`,
  total: "Total paid",
  technician: (name: string) => `Technician: ${name}`,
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

function receiptHtml(facts: Extract<ReceiptPage, { outcome: "found" }>) {
  const customer = [shortName(facts.customerName), facts.address]
    .filter((part): part is string => Boolean(part))
    .map(escapeHtml)
    .join(" · ");
  const tech = shortName(facts.techName);
  const method = text.method[facts.paymentMethod];
  const total = formatMoney((facts.amountCents + facts.taxCents) as Cents);
  const body = [
    businessHeader(facts.business, facts.logoUrl),
    `<div class="card"><div class="head"><h1>${escapeHtml(text.title(facts.number))}</h1>`,
    `<div class="sum">${total}</div>`,
    `<p class="paid">&#10003; ${escapeHtml(text.paid(paidAt(facts.closedAt, facts.timeZone)))}</p></div>`,
    `<div class="row"><div>${escapeHtml(facts.title)}${customer ? `<div class="muted small">${customer}</div>` : ""}</div><div>${formatMoney(facts.amountCents)}</div></div>`,
    facts.taxCents === 0
      ? ""
      : `<div class="row"><span>${text.tax(taxPercentText(facts.taxBasisPoints))}</span><span>${formatMoney(facts.taxCents)}</span></div>`,
    `<div class="row total"><span>${text.total}</span><span>${total}</span></div>`,
    `<div class="row muted"><span>${method}</span></div>`,
    "</div>",
    tech ? `<p class="muted">${escapeHtml(text.technician(tech))}</p>` : "",
    poweredBy,
  ].join("");
  return htmlPage(text.title(facts.number), body);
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
