// The parts the pages with no login share: receipt (B126), estimate (B333) and a job's link (B654).
// Tiny HTML, no script. The link token is never logged.
import { PRODUCT_NAME, usPhoneText } from "@jovi/shared";
import type { Context } from "hono";
import { routePath } from "hono/route";
import { isConnectionLost } from "../db";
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

/** `extraStyle` is CSS we wrote, after the shared one. */
export const htmlPage = (title: string, body: string, extraStyle = "") => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${style}${extraStyle}</style>
</head><body>${body}</body></html>`;

/** "LP" for "Lock Pros": the first letter of the first two words. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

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
    : `<div class="badge" aria-hidden="true">${escapeHtml(initials(business.name))}</div>`;

/** `action` is HTML we wrote, at the end of the line: a Call link. */
export function businessHeader(business: PageBusiness, logoUrl: string | null, action = "") {
  const { name, phone, city, region } = business;
  const place = city && region ? `${city}, ${region}` : null;
  const reach = [phone && usPhoneText(phone), place].filter(Boolean).join(" · ");
  return `<div class="biz">${mark(business, logoUrl)}<div><div class="name">${escapeHtml(name)}</div>${reach ? `<div class="muted">${escapeHtml(reach)}</div>` : ""}</div>${action}</div>`;
}

export const poweredBy = `<footer class="muted">Powered by ${PRODUCT_NAME}</footer>`;

/** A page body with only a title and one line, under the business when it may be named. */
export const messageBody = (
  title: string,
  line: string,
  shown?: { business: PageBusiness; logoUrl: string | null },
) =>
  `${shown ? businessHeader(shown.business, shown.logoUrl) : ""}<h1>${escapeHtml(title)}</h1><p>${escapeHtml(line)}</p>${poweredBy}`;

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
  down: () => Response,
): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    const appError = toAppError(error);
    if (!isConnectionLost(error) && appError.kind !== "unavailable") throw error;
    const original = appError.cause ?? appError;
    const context = { requestId: c.get("requestId"), route: routePath(c, -1) };
    c.get("logger").error(`${name} without the database`, {
      code: appError.code,
      route: context.route,
      error: original,
    });
    errorReporter.capture(original, context);
    c.set("errorReported", true);
    return down();
  }
}
