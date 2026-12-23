// The receipt page (B126): GET /r/{token}, tiny HTML, no login, read only, outside /v1. Same
// headers and look as the unsubscribe pages; layout from the approved design
// (design/mobile/new-customer-pages-sms-mobile-web/customer-receipt-page-paid.png). The token is
// never logged: the access log keeps the route pattern only. With a logo (B148) the image takes
// the initials badge's place; it loads from the logo link, which redirects to Storage.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email, 2026-12-21-0730-business-logo
import {
  formatMoney,
  type PaymentMethod,
  PRODUCT_NAME,
  pageTokenSchema,
  showReceipt,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { escapeHtml } from "../../../../platform/html";
import { type AppEnv, toAppError, toHonoPath } from "../../../../platform/http";
import type { ReceiptPage } from "../../application/receipt";

export interface ReceiptPageDeps {
  receiptPage: (token: string) => Promise<ReceiptPage>;
  /** Origins logo images load from (the logo link, then Storage); empty when there is no logo. */
  logoImageSources: () => string[];
}

// Every word the page shows (English, US pilot).
const text = {
  title: (number: number) => `Receipt R-${number}`,
  paid: (at: string) => `Paid · ${at}`,
  total: "Total paid",
  technician: (name: string) => `Technician: ${name}`,
  poweredBy: `Powered by ${PRODUCT_NAME}`,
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

const csp = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";

/** Images only from the given origins, and only when the page shows a logo. */
const headers = (imageSources: string[]) => ({
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
  "Content-Security-Policy":
    imageSources.length > 0 ? `${csp}; img-src ${imageSources.join(" ")}` : csp,
});

const style = [
  "body{font-family:system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;color:#1f2933;background:#f6f7f9}",
  ".biz{display:flex;align-items:center;gap:.75rem}",
  ".logo{width:3rem;height:3rem;border-radius:.5rem;object-fit:contain}",
  ".badge{width:3rem;height:3rem;border-radius:50%;background:#1f2933;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600}",
  ".name{font-weight:600;font-size:1.125rem}.muted{color:#52606d}",
  ".paid{display:inline-block;background:#e3f4e8;color:#1e7b3a;border-radius:.5rem;padding:.4rem .75rem;margin:1rem 0 .5rem}",
  ".card{background:#fff;border:1px solid #e4e7eb;border-radius:.75rem}",
  ".row{display:flex;justify-content:space-between;padding:.9rem 1rem;border-top:1px solid #e4e7eb}",
  ".row:first-child{border-top:0}.total{font-weight:700}",
  "footer{text-align:center;margin-top:3rem}",
].join("");

/** "LP" for "Lock Pros": the first letter of the first two words. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

/** "Maria G." for "Maria Garcia": first word and the last word's initial; null when none. */
export const shortName = (name: string | null) => {
  const words = (name ?? "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const first = words[0] as string;
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return last ? `${first} ${last[0]?.toUpperCase()}.` : first;
};

/** "(512) 555-0100" for a US number, as saved otherwise. */
const phoneOf = (phone: string) => {
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return us ? `(${us[1]}) ${us[2]}-${us[3]}` : phone;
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

function htmlPage(title: string, body: string) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${style}</style>
</head><body>${body}</body></html>`;
}

type Business = { name: string; phone: string | null };

/** The logo when there is a link to show, else the initials badge. */
const mark = (business: Business, logoUrl: string | null) =>
  logoUrl
    ? `<img class="logo" src="${escapeHtml(logoUrl)}" alt="" width="48" height="48">`
    : `<div class="badge" aria-hidden="true">${escapeHtml(initials(business.name))}</div>`;

const businessHeader = (business: Business, logoUrl: string | null) =>
  `<div class="biz">${mark(business, logoUrl)}<div><div class="name">${escapeHtml(business.name)}</div>${business.phone ? `<div class="muted">${escapeHtml(phoneOf(business.phone))}</div>` : ""}</div></div>`;

function receiptHtml(facts: Extract<ReceiptPage, { outcome: "found" }>) {
  const customer = [shortName(facts.customerName), facts.address]
    .filter((part): part is string => Boolean(part))
    .map(escapeHtml)
    .join(" · ");
  const tech = shortName(facts.techName);
  const method = text.method[facts.paymentMethod];
  const body = [
    businessHeader(facts.business, facts.logoUrl),
    `<div class="paid">&#10003; ${escapeHtml(text.paid(paidAt(facts.closedAt, facts.timeZone)))}</div>`,
    `<h1>${escapeHtml(text.title(facts.number))}</h1>`,
    customer ? `<p class="muted">${customer}</p>` : "",
    `<div class="card"><div class="row"><span>${escapeHtml(facts.title)}</span><span>${formatMoney(facts.amountCents)}</span></div>`,
    `<div class="row total"><span>${text.total}</span><span>${formatMoney(facts.amountCents)}</span></div>`,
    `<div class="row muted"><span>${method}</span></div>`,
    "</div>",
    tech ? `<p class="muted">${escapeHtml(text.technician(tech))}</p>` : "",
    `<footer class="muted">${text.poweredBy}</footer>`,
  ].join("");
  return htmlPage(text.title(facts.number), body);
}

function messagePage(
  title: string,
  body: string,
  business?: { business: Business; logoUrl: string | null },
) {
  return htmlPage(
    title,
    `${business ? businessHeader(business.business, business.logoUrl) : ""}<h1>${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p><footer class="muted">${text.poweredBy}</footer>`,
  );
}

const answer = (
  c: Context<AppEnv>,
  status: 200 | 404 | 410 | 503,
  html: string,
  imageSources: string[] = [],
) => c.body(html, status, headers(imageSources));

export function mountReceiptPage(app: Hono<AppEnv>, deps: ReceiptPageDeps) {
  app.get(toHonoPath(showReceipt.path), async (c) => {
    // The link token checked at the edge (input-and-data standard): a bad one costs no query.
    const parsed = pageTokenSchema.safeParse(c.req.param("token"));
    if (!parsed.success) return answer(c, 404, messagePage(text.badTitle, text.bad));
    let facts: ReceiptPage;
    try {
      facts = await deps.receiptPage(parsed.data);
    } catch (error) {
      if (toAppError(error).kind !== "unavailable") throw error;
      return answer(c, 503, messagePage(text.downTitle, text.down));
    }
    if (facts.outcome === "not_found") return answer(c, 404, messagePage(text.badTitle, text.bad));
    const images = facts.logoUrl ? deps.logoImageSources() : [];
    if (facts.outcome === "expired")
      return answer(c, 410, messagePage(text.expiredTitle, text.expired, facts), images);
    return answer(c, 200, receiptHtml(facts), images);
  });
}
