// The logo link (B148): GET /logo/{token}, no login, outside /v1. Customer emails and the
// receipt page show it; it answers a 302 to a short signed read link of the business's current
// logo, so the bucket stays private and a replaced or removed logo stops at once. The token and
// the signed link are never logged: the access log keeps the route pattern only.
// Spec: agent-os/specs/2026-12-21-0730-business-logo
import { pageTokenSchema, showBusinessLogo } from "@jovi/shared";
import type { Context, Hono } from "hono";
import { type AppEnv, toHonoPath } from "../../../../platform/http";
import type { openLogoLink } from "../../application/business-logo";

export interface LogoPageDeps {
  openLogoLink: ReturnType<typeof openLogoLink>;
}

const shared = { "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };

const plain = (c: Context<AppEnv>, status: 404 | 503, text: string) =>
  c.body(text, status, {
    ...shared,
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });

export function mountLogoPage(app: Hono<AppEnv>, deps: LogoPageDeps) {
  app.get(toHonoPath(showBusinessLogo.path), async (c) => {
    // Checked at the edge: a bad token costs no query.
    const parsed = pageTokenSchema.safeParse(c.req.param("token"));
    if (!parsed.success) return plain(c, 404, "Not found");
    const result = await deps.openLogoLink(parsed.data);
    if (result.ok) {
      return c.body(null, 302, {
        ...shared,
        Location: result.value.url,
        "Cache-Control": "private, max-age=60",
      });
    }
    if (result.error === "not_found") return plain(c, 404, "Not found");
    // Step and status only, never the token or a link.
    c.get("logger").warn("logo link not signed", {
      reason: result.storage.reason,
      step: result.storage.step,
      status: result.storage.status,
    });
    if (result.error === "storage_refused") return plain(c, 404, "Not found");
    return plain(c, 503, "Try again in a minute");
  });
}
