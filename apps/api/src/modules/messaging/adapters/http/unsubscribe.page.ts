// The email unsubscribe pages (B125): tiny HTML, no login, outside /v1. GET shows, POST
// unsubscribes (the page button, or the mail app's one-click POST, RFC 8058). The token and the
// address are never logged: the access log keeps the route pattern only.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import {
  confirmUnsubscribe,
  MAX_PAGE_BODY_BYTES,
  pageTokenSchema,
  showUnsubscribe,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { isConnectionLost } from "../../../../platform/db";
import { escapeHtml } from "../../../../platform/html";
import { type AppEnv, orDownPage, toHonoPath } from "../../../../platform/http";
import type { ErrorReporter } from "../../../../platform/monitoring";
import type { UnsubscribeOutcome } from "../../application/ports";

export interface UnsubscribePageDeps {
  unsubscribeTarget: (token: string) => Promise<UnsubscribeOutcome>;
  unsubscribe: (token: string) => Promise<UnsubscribeOutcome>;
  errorReporter: ErrorReporter;
}

// Every word the pages show (English, US pilot).
const text = {
  showTitle: "Unsubscribe",
  show: (name: string) => `Stop emails from ${name}? Receipts for your jobs still come.`,
  button: "Unsubscribe",
  doneTitle: "You are unsubscribed",
  done: (name: string) => `${name} will not send you review requests by email anymore.`,
  badTitle: "This link does not work",
  bad: "Open the link from the latest email, or ask the business to stop emails.",
  downTitle: "Try again in a minute",
  down: "We could not save this right now. Nothing changed.",
  lostOnPress: "We can't tell if this was saved. Open the link and try again.",
  tooBigTitle: "This request is too large",
  tooBig: "Open the link from the email again.",
};

const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
};

/** title and body are plain text; form is HTML we wrote. */
function page(
  c: Context<AppEnv>,
  status: 200 | 404 | 413 | 503,
  title: string,
  body: string,
  form = "",
) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#1f2933}button{font-size:1rem;padding:.75rem 1.5rem}</style>
</head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p>${form}</body></html>`;
  return c.body(html, status, headers);
}

const notFoundPage = (c: Context<AppEnv>) => page(c, 404, text.badTitle, text.bad);

/** The link token checked at the edge (input-and-data standard), or null: a bad link page. */
const tokenOf = (c: Context<AppEnv>) => {
  const parsed = pageTokenSchema.safeParse(c.req.param("token"));
  return parsed.success ? parsed.data : null;
};

export function mountUnsubscribePages(app: Hono<AppEnv>, deps: UnsubscribePageDeps) {
  /** A database that is down answers a page, not JSON; anything else goes to the error handler. */
  const orDown = (c: Context<AppEnv>, work: () => Promise<Response>) =>
    orDownPage(
      c,
      { name: "unsubscribe page", errorReporter: deps.errorReporter },
      work,
      ({ cause }) => {
        // Lost at the commit, the press may be saved (B844). A busy database saved nothing.
        const mayBeSaved = c.req.method === "POST" && isConnectionLost(cause);
        return page(c, 503, text.downTitle, mayBeSaved ? text.lostOnPress : text.down);
      },
    );

  const path = toHonoPath(showUnsubscribe.path);
  // A one-click POST sends "List-Unsubscribe=One-Click"; the body is never read beyond this.
  app.use(
    path,
    bodyLimit({
      maxSize: MAX_PAGE_BODY_BYTES,
      onError: (c) => page(c, 413, text.tooBigTitle, text.tooBig),
    }),
  );

  app.get(path, (c) =>
    orDown(c, async () => {
      const token = tokenOf(c);
      if (token === null) return notFoundPage(c);
      const found = await deps.unsubscribeTarget(token);
      if (found.outcome === "not_found") return notFoundPage(c);
      const action = escapeHtml(c.req.path);
      const form = `<form method="post" action="${action}"><button type="submit">${text.button}</button></form>`;
      return page(c, 200, text.showTitle, text.show(found.name), form);
    }),
  );

  app.post(toHonoPath(confirmUnsubscribe.path), (c) =>
    orDown(c, async () => {
      const token = tokenOf(c);
      if (token === null) return notFoundPage(c);
      const done = await deps.unsubscribe(token);
      if (done.outcome === "not_found") return notFoundPage(c);
      return page(c, 200, text.doneTitle, text.done(done.name));
    }),
  );
}
