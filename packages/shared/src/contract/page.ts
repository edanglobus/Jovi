// Pages: tiny HTML the API renders for people with no app and no login (unsubscribe, receipt).
// Not JSON, so not in apiRoutes or openapi.yaml; the app serves exactly apiRoutes + pageRoutes.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe (B125).
import { z } from "zod";

export interface PageRoute {
  /** camelCase verb + noun, like a route id: showUnsubscribe. */
  id: string;
  method: "get" | "post";
  /** Outside /v1 and /auth (no sign-in): /email/unsubscribe/{token}. */
  path: string;
  /** The module that owns the page. */
  tag: string;
  summary: string;
  params?: z.ZodObject;
}

/** Keeps the literal types of a page, like defineRoute. */
export const definePage = <const P extends PageRoute>(page: P): P => page;

/** Biggest body a page POST takes: a one-click unsubscribe sends "List-Unsubscribe=One-Click". */
export const MAX_PAGE_BODY_BYTES = 1024;

/** The opaque link token: "v1." and base64url. Its content is only read by the API. */
export const pageTokenSchema = z.string().regex(/^v1\.[A-Za-z0-9_-]{40,700}$/);
