// The estimate page (B333): GET and POST /e/{token}, tiny HTML, no login, outside /v1. GET shows
// the version and changes nothing, as mail scanners open links; only the POST of a button decides.
// Layout from design/v4/v0-release/customer-approve-estimate.png. The API never logs the
// token: its access log keeps the route pattern only.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
import {
  answerEstimate as answerEstimateRoute,
  type EstimateDecision,
  estimateAnswerFormSchema,
  formatMoney,
  MAX_PAGE_BODY_BYTES,
  PRODUCT_NAME,
  pageTokenSchema,
  showEstimate as showEstimateRoute,
  taxPercentText,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { routePath } from "hono/route";
import { isConnectionLost } from "../../../../platform/db";
import type { AppError } from "../../../../platform/errors";
import { escapeHtml } from "../../../../platform/html";
import { type AppEnv, toAppError, toHonoPath } from "../../../../platform/http";
import type { ErrorReporter } from "../../../../platform/monitoring";
import type { DecideEstimate, EstimatePage } from "../../application/estimate-page";
import { phoneText } from "../../application/phone-text";
import { answerPage, businessHeader, htmlPage, messageBody } from "./customer-page";

export interface EstimatePageDeps {
  estimatePage: (token: string) => Promise<EstimatePage>;
  answerEstimate: (
    token: string,
    decision: EstimateDecision,
    decide: DecideEstimate,
  ) => Promise<EstimatePage>;
  /** The jobs module's door (app.ts). */
  decideEstimate: DecideEstimate;
  /** Origins logo images load from; empty when there is no logo. */
  logoImageSources: () => string[];
  errorReporter: ErrorReporter;
}

type Found = Extract<EstimatePage, { outcome: "found" }>;

// Every word the page shows (English, US pilot).
const text = {
  number: (number: number) => `Estimate E-${number}`,
  heading: (number: number, customer: string | null) =>
    customer ? `Estimate E-${number} for ${customer}` : `Estimate E-${number}`,
  validUntil: (day: string) => `valid until ${day}`,
  tax: (rate: string) => `Tax ${rate}`,
  total: "Total",
  approve: "Approve estimate",
  decline: "Decline",
  agree: (name: string) =>
    `By approving you agree to this price. ${name} will contact you to book a time.`,
  sentWith: `Sent with ${PRODUCT_NAME}.`,
  answered: { approved: "Estimate approved", declined: "Estimate declined" } satisfies Record<
    EstimateDecision,
    string
  >,
  changedMind: (phone: string) => `Changed your mind? Call ${phone}`,
  closedTitle: "This estimate is not open anymore",
  closed: "Call the business for a new one, or open the link in their latest email.",
  badTitle: "This link does not work",
  bad: "Open the link from the latest email, or call the business.",
  noAnswerTitle: "We did not get your answer",
  noAnswer: "Nothing changed. Open the link from the email again and press Approve or Decline.",
  tooBigTitle: "This request is too large",
  tooBig: "Nothing changed. Open the link from the email again.",
  downTitle: "Try again in a minute",
  down: "We could not reach this estimate right now. Nothing changed.",
  // The connection can be lost after the answer was saved.
  downOnAnswer: "Open the link again to see if your answer was saved.",
};

// Colors from packages/tokens. Text a person typed may be one long word: it wraps, never widens.
const style = [
  "body{color:#0E1B2B;background:#F7F6F3;overflow-wrap:anywhere}",
  ".muted{color:#5A6270}.badge{background:#0E1B2B;border-radius:.75rem;flex:none}.logo{flex:none}",
  ".head h1{font-size:1rem;font-weight:400;color:#3B4350;margin:0}",
  ".card{border-color:#E6E3DC;border-radius:1rem;margin-top:1.25rem}.head{padding:1.25rem 1rem}",
  ".sum{font-size:2.25rem;font-weight:700;margin:.25rem 0}",
  ".row{border-color:#E6E3DC;gap:1rem;align-items:center}.row>:last-child{flex:none}",
  ".row.tax{padding-bottom:0}.row.total{border-top:0;font-size:1.125rem}",
  ".item{font-weight:500}.small{font-size:.875rem}",
  ".note{white-space:pre-line;color:#3B4350}",
  ".state{font-weight:600;font-size:1.125rem;margin:1.5rem 0 0}",
  "button{display:block;width:100%;min-height:3rem;margin-top:1rem;font:inherit;font-weight:600;color:#0E1B2B;background:#fff;border:1px solid #0E1B2B;border-radius:999px;cursor:pointer}",
  "button.quiet{font-weight:500;color:#3B4350;border-color:#D6D2C9}",
  "button:focus-visible{outline:3px solid #155EEF;outline-offset:2px}",
  "footer{margin-top:1.25rem;font-size:.875rem}",
].join("");

const page = (title: string, body: string) => htmlPage(title, body, style);
const messagePage = (title: string, line: string) =>
  page(title, `<main>${messageBody(title, line)}</main>`);

/** "Jan 21" in the business's time zone, never broken over two lines. */
const dayText = (at: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" })
    .format(new Date(at))
    .replace(" ", "\u00a0");

const row = (left: string, right: string, kind = "") =>
  `<div class="row ${kind}"><div>${left}</div><div>${right}</div></div>`;

function linesHtml(facts: Found) {
  const items = facts.lines.map((line) =>
    row(
      `<div class="item">${escapeHtml(line.text)}</div><div class="muted small">${line.quantity} × ${formatMoney(line.unitCents)}</div>`,
      formatMoney(line.totalCents),
    ),
  );
  const tax =
    facts.taxCents > 0
      ? row(
          `<span class="muted">${text.tax(taxPercentText(facts.taxBasisPoints))}</span>`,
          formatMoney(facts.taxCents),
          "tax",
        )
      : "";
  return `<div class="card">${items.join("")}${tax}${row(text.total, formatMoney(facts.totalCents), "total")}</div>`;
}

/** The two buttons, while the version can be decided. No action: it posts to this same link. */
const answerForm = (name: string) =>
  `<form method="post"><button type="submit" name="decision" value="approved">&#10003; ${text.approve}</button><button type="submit" name="decision" value="declined" class="quiet">${text.decline}</button></form><footer class="muted">${escapeHtml(text.agree(name))} ${text.sentWith}</footer>`;

function answeredHtml({ status, decidedAt, timeZone, business }: Found) {
  if (status === "sent") return "";
  const day = decidedAt ? ` · ${dayText(decidedAt, timeZone)}` : "";
  const changedMind =
    status === "declined" && business.phone
      ? `<p class="muted">${escapeHtml(text.changedMind(phoneText(business.phone)))}</p>`
      : "";
  return `<p class="state" role="status">${text.answered[status]}${day}</p>${changedMind}`;
}

function estimateHtml(facts: Found) {
  const { business, status, customerName, number, timeZone } = facts;
  const isOpen = status === "sent";
  const about = isOpen
    ? `${facts.title} · ${text.validUntil(dayText(facts.validUntil, timeZone))}`
    : facts.title;
  return page(
    isOpen ? text.number(number) : text.answered[status],
    [
      "<main>",
      businessHeader(business, facts.logoUrl),
      answeredHtml(facts),
      `<div class="card head"><h1>${escapeHtml(text.heading(number, customerName))}</h1>`,
      `<div class="sum">${formatMoney(facts.totalCents)}</div><div class="muted">${escapeHtml(about)}</div></div>`,
      linesHtml(facts),
      facts.note ? `<p class="note">“${escapeHtml(facts.note)}”</p>` : "",
      isOpen ? answerForm(business.name) : `<footer class="muted">${text.sentWith}</footer>`,
      "</main>",
    ].join(""),
  );
}

type Status = Parameters<typeof answerPage>[1];
const answer = (c: Context<AppEnv>, status: Status, html: string, images: string[] = []) =>
  answerPage(c, status, html, { form: true, images });

const badLink = (c: Context<AppEnv>) => answer(c, 404, messagePage(text.badTitle, text.bad));

/** The one answer in the form, or null: none, unknown, given twice or not a form post. */
async function decisionOf(c: Context<AppEnv>): Promise<EstimateDecision | null> {
  const type = c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/x-www-form-urlencoded") return null;
  const [decision, ...more] = new URLSearchParams(await c.req.text()).getAll("decision");
  const form = estimateAnswerFormSchema.safeParse({ decision });
  return form.success && more.length === 0 ? form.data.decision : null;
}

export function mountEstimatePage(app: Hono<AppEnv>, deps: EstimatePageDeps) {
  /** `pressed` is the button that was posted: 409 when the other answer stands. */
  const show = (c: Context<AppEnv>, facts: EstimatePage, pressed?: EstimateDecision) => {
    if (facts.outcome === "not_found") return badLink(c);
    const images = facts.logoUrl ? deps.logoImageSources() : [];
    if (facts.outcome === "closed") {
      const body = messageBody(text.closedTitle, text.closed, facts);
      return answer(c, 410, page(text.closedTitle, `<main>${body}</main>`), images);
    }
    const isOther = pressed && facts.status !== "sent" && facts.status !== pressed;
    return answer(c, isOther ? 409 : 200, estimateHtml(facts), images);
  };

  /** The error handler never sees a 503 page, so it is logged and reported here. Never the token. */
  const report = (c: Context<AppEnv>, error: AppError) => {
    const original = error.cause ?? error;
    const context = { requestId: c.get("requestId"), route: routePath(c, -1) };
    c.get("logger").error("estimate page without the database", {
      code: error.code,
      route: context.route,
      error: original,
    });
    deps.errorReporter.capture(original, context);
    c.set("errorReported", true);
  };

  /** Checks the link token at the edge; a database that is down answers a page, not JSON. */
  const withToken = async (c: Context<AppEnv>, work: (token: string) => Promise<Response>) => {
    const parsed = pageTokenSchema.safeParse(c.req.param("token"));
    if (!parsed.success) return badLink(c);
    try {
      return await work(parsed.data);
    } catch (error) {
      const appError = toAppError(error);
      if (!isConnectionLost(error) && appError.kind !== "unavailable") throw error;
      report(c, appError);
      const line = c.req.method === "POST" ? text.downOnAnswer : text.down;
      return answer(c, 503, messagePage(text.downTitle, line));
    }
  };

  const path = toHonoPath(showEstimateRoute.path);
  app.use(
    path,
    bodyLimit({
      maxSize: MAX_PAGE_BODY_BYTES,
      onError: (c) => answer(c, 413, messagePage(text.tooBigTitle, text.tooBig)),
    }),
  );
  app.get(path, (c) => withToken(c, async (token) => show(c, await deps.estimatePage(token))));
  app.post(toHonoPath(answerEstimateRoute.path), (c) =>
    withToken(c, async (token) => {
      const decision = await decisionOf(c);
      if (!decision) return answer(c, 400, messagePage(text.noAnswerTitle, text.noAnswer));
      return show(c, await deps.answerEstimate(token, decision, deps.decideEstimate), decision);
    }),
  );
}
