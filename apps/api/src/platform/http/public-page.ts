// The parts the pages with no login share: receipt (B126), estimate (B333) and a job's link (B654).
// Tiny HTML, no script. The link token is never logged.
import { initialsOf, PRODUCT_NAME, usPhoneText } from "@jovi/shared";
import type { Context } from "hono";
import { routePath } from "hono/route";
import { look } from "../customer-look";
import type { AppError } from "../errors";
import { escapeHtml } from "../html";
import type { ErrorReporter } from "../monitoring";
import type { AppEnv } from "./context";
import { toAppError } from "./errors";

const csp = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";

interface HeaderNeeds {
  /** Origins images load from; none when the page shows no logo. */
  images?: string[];
  /** The page may post a form to itself. */
  form?: boolean;
}

const headers = ({ images = [], form = false }: HeaderNeeds) => ({
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
  "Content-Security-Policy": [
    csp,
    ...(form ? ["form-action 'self'"] : []),
    ...(images.length > 0 ? [`img-src ${images.join(" ")}`] : []),
  ].join("; "),
});

export type PageStatus = 200 | 400 | 403 | 404 | 409 | 410 | 413 | 422 | 429 | 503;

export const answerPage = (
  c: Context<AppEnv>,
  status: PageStatus,
  html: string,
  needs: HeaderNeeds = {},
) => c.body(html, status, headers(needs));

/** After a press that worked: loading the page again never repeats it. */
export function seePage(c: Context<AppEnv>, path: string) {
  const {
    "Cache-Control": cache,
    "Referrer-Policy": referrer,
    "X-Robots-Tag": robots,
  } = headers({});
  return c.body(null, 303, {
    Location: path,
    "Cache-Control": cache,
    "Referrer-Policy": referrer,
    "X-Robots-Tag": robots,
  });
}

// The job link's pages have it too, with their own .sum and .small: ours stay inside .head and .row.
// Text a person typed may be one long word: it wraps, never widens.
const style = [
  `body{font-family:system-ui,sans-serif;max-width:32rem;margin:0 auto;padding:1.25rem 1rem 2rem;color:${look.ink};background:${look.ground};overflow-wrap:anywhere}`,
  "h1{font-size:1.75rem;line-height:1.2;font-weight:700;letter-spacing:-.02em}",
  ".biz{display:flex;align-items:center;gap:.75rem;padding:0 .25rem .375rem}",
  ".logo{width:2.75rem;height:2.75rem;border-radius:.75rem;object-fit:contain;flex:none}",
  `.badge{width:2.75rem;height:2.75rem;border-radius:.75rem;background:${look.ink};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600;flex:none}`,
  `.name{font-weight:600;font-size:1.125rem;line-height:1.35}.muted{color:${look.quiet}}.row .small{font-size:.875rem}`,
  ".card{background:#fff;border-radius:1rem;margin-top:.75rem}",
  `.head{padding:.9375rem 1rem 1rem}.head h1{font-size:.9375rem;line-height:1.35;font-weight:400;letter-spacing:0;color:${look.quiet};margin:0}.head p{margin:0}`,
  `.head .sum{font-size:2.25rem;line-height:1.25;font-weight:700;letter-spacing:-.03em}.paid{color:${look.paid};font-weight:600}`,
  ".row{display:flex;justify-content:space-between;align-items:center;gap:1rem;margin:0 1rem;padding:.8125rem 0}.row>:last-child{flex:none}",
  `.row+.row{border-top:1px solid ${look.line}}`,
  ".total{font-weight:600}.total>:last-child{font-size:1.375rem;font-weight:700;letter-spacing:-.02em}",
  `button{display:block;width:100%;min-height:3.125rem;margin-top:1.25rem;font:inherit;font-weight:600;color:#fff;background:${look.ink};border:0;border-radius:999px;cursor:pointer}`,
  `button.quiet{margin-top:.25rem;font-weight:500;color:${look.quiet};background:none}`,
  `button:focus-visible,a:focus-visible{outline:3px solid ${look.ink};outline-offset:2px}`,
  "footer{text-align:center;margin-top:2rem;font-size:.8125rem;line-height:1.4}",
].join("");

/** `extraStyle` is CSS we wrote, after the shared one. */
export const htmlPage = (title: string, body: string, extraStyle = "") => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${style}${extraStyle}</style>
</head><body>${body}</body></html>`;

export interface PageBusiness {
  name: string;
  phone: string | null;
  city?: string | null;
  region?: string | null;
}

/** The logo when there is a link to show, else the initials badge. */
const mark = (business: PageBusiness, logoUrl: string | null) =>
  logoUrl
    ? `<img class="logo" src="${escapeHtml(logoUrl)}" alt="" width="48" height="48">`
    : `<div class="badge" aria-hidden="true">${escapeHtml(initialsOf(business.name))}</div>`;

/** `action` is HTML we wrote, at the end of the line: a Call link. */
export function businessHeader(business: PageBusiness, logoUrl: string | null, action = "") {
  const { name, phone, city, region } = business;
  const place = city && region ? `${city}, ${region}` : null;
  const reach = [phone && usPhoneText(phone), place].filter(Boolean).join(" · ");
  return `<div class="biz">${mark(business, logoUrl)}<div><div class="name">${escapeHtml(name)}</div>${reach ? `<div class="muted">${escapeHtml(reach)}</div>` : ""}</div>${action}</div>`;
}

export const sentWith = `<footer class="muted">Sent with ${PRODUCT_NAME}</footer>`;

/**
 * A page body with only a title and one line, under the business when it may be named. `form` is
 * HTML we wrote.
 */
export const messageBody = (
  title: string,
  line: string,
  shown?: { business: PageBusiness; logoUrl: string | null },
  form = "",
) =>
  `${shown ? businessHeader(shown.business, shown.logoUrl) : ""}<h1>${escapeHtml(title)}</h1><p>${escapeHtml(line)}</p>${form}${sentWith}`;

/** Empty when it is not a form post. */
async function postedForm(c: Context<AppEnv>) {
  const type = c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase();
  const isForm = type === "application/x-www-form-urlencoded";
  return new URLSearchParams(isForm ? await c.req.text() : "");
}

/** The one value of a field in a posted form. Null: none, given twice, or not a form post. */
export async function formValue(c: Context<AppEnv>, field: string): Promise<string | null> {
  const [value, ...more] = (await postedForm(c)).getAll(field);
  return value !== undefined && more.length === 0 ? value : null;
}

/** Many fields of a posted form. Blank: not sent, as a radio nobody picked. Null: given twice. */
export async function formFields<Field extends string>(
  c: Context<AppEnv>,
  fields: readonly Field[],
): Promise<Record<Field, string | null>> {
  const form = await postedForm(c);
  const read = (field: Field) => {
    const [value = "", ...more] = form.getAll(field);
    return more.length === 0 ? value : null;
  };
  return Object.fromEntries(fields.map((field) => [field, read(field)])) as Record<
    Field,
    string | null
  >;
}

/**
 * Runs a page's work; a database that is down answers `down`, a page and not JSON. The error handler
 * never sees that 503, so it is logged and reported here, by the page's `name`. Never the token.
 */
export async function orDownPage(
  c: Context<AppEnv>,
  { name, errorReporter }: { name: string; errorReporter: ErrorReporter },
  work: () => Promise<Response>,
  down: (error: AppError) => Response,
): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    const appError = toAppError(error);
    if (appError.kind !== "unavailable") throw error;
    const original = appError.cause ?? appError;
    const context = { requestId: c.get("requestId"), route: routePath(c, -1) };
    c.get("logger").error(`${name} without the database`, {
      code: appError.code,
      route: context.route,
      error: original,
    });
    errorReporter.capture(original, context);
    c.set("errorReported", true);
    return down(appError);
  }
}
