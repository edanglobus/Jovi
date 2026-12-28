// The parts the pages with no login share: receipt (B126), estimate (B333) and a job's link (B654).
// Tiny HTML, no script. The link token is never logged.
import { initialsOf, PRODUCT_NAME, usPhoneText } from "@jovi/shared";
import type { Context } from "hono";
import { routePath } from "hono/route";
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
// Colors from packages/tokens. Text a person typed may be one long word: it wraps, never widens.
const style = [
  "body{font-family:system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;color:#0E1B2B;background:#F7F6F3;overflow-wrap:anywhere}",
  "h1{font-size:1.5rem;line-height:1.25;font-weight:600}",
  ".biz{display:flex;align-items:center;gap:.75rem}",
  ".logo{width:3rem;height:3rem;border-radius:.5rem;object-fit:contain;flex:none}",
  ".badge{width:3rem;height:3rem;border-radius:.75rem;background:#0E1B2B;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600;flex:none}",
  ".name{font-weight:600;font-size:1.125rem}.muted{color:#5A6270}.row .small{font-size:.875rem}",
  ".card{background:#fff;border:1px solid #E6E3DC;border-radius:1rem;margin-top:1.25rem}",
  ".head{padding:1.25rem 1rem}.head h1{font-size:1rem;font-weight:400;color:#3B4350;margin:0}.head p{margin:0}",
  ".head .sum{font-size:2.25rem;font-weight:700;margin:.25rem 0}.paid{color:#0B7A55;font-weight:600}",
  ".row{display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:.9rem 1rem;border-top:1px solid #E6E3DC}.row>:last-child{flex:none}",
  ".row:first-child{border-top:0}.total{font-weight:700}",
  "button{display:block;width:100%;min-height:3rem;margin-top:1rem;font:inherit;font-weight:600;color:#fff;background:#0E1B2B;border:1px solid #0E1B2B;border-radius:999px;cursor:pointer}",
  "button.quiet{font-weight:500;color:#3B4350;background:none;border-color:#D6D2C9}",
  "button:focus-visible{outline:3px solid #155EEF;outline-offset:2px}",
  "footer{text-align:center;margin-top:2rem;font-size:.875rem}",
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

export const poweredBy = `<footer class="muted">Powered by ${PRODUCT_NAME}</footer>`;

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
  `${shown ? businessHeader(shown.business, shown.logoUrl) : ""}<h1>${escapeHtml(title)}</h1><p>${escapeHtml(line)}</p>${form}${poweredBy}`;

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
