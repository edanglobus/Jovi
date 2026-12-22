// HTTP side of tech invites (specs 2026-12-13-2005-tech-invites, 2026-12-15-0635-team-list).
import {
  cancelInvite as cancelInviteRoute,
  createInvite as createInviteRoute,
  joinInvite as joinInviteRoute,
  listInvites as listInvitesRoute,
  previewInvite as previewInviteRoute,
  resendInvite as resendInviteRoute,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { conflict, notFound, rateLimited } from "../../../../platform/errors";
import {
  type AppEnv,
  assertCan,
  clientIp,
  mountRoute,
  UNKNOWN_IP,
} from "../../../../platform/http";
import {
  type RateLimitCheck,
  type RateLimits,
  retryAfterSeconds,
} from "../../../../platform/rate-limit";
import type {
  cancelInvite,
  createInvite,
  joinInvite,
  listInvites,
  previewInvite,
  resendInvite,
} from "../../application/invites";
import type { InviteContact } from "../../application/ports";

export interface InviteRouteDeps {
  createInvite: ReturnType<typeof createInvite>;
  joinInvite: ReturnType<typeof joinInvite>;
  listInvites: ReturnType<typeof listInvites>;
  previewInvite: ReturnType<typeof previewInvite>;
  resendInvite: ReturnType<typeof resendInvite>;
  cancelInvite: ReturnType<typeof cancelInvite>;
  /** Proxies in front (TRUSTED_PROXY_COUNT), for the real client address. */
  trustedProxyCount: number;
  /** Shared by every API instance (B178). */
  rateLimits: RateLimits;
}

// Join limits (B52): every call counts. More per address because a shop's techs share one network.
const JOIN_WINDOW_MS = 15 * 60 * 1000;
const JOIN_TRIES_PER_USER = 10;
const JOIN_TRIES_PER_IP = 30;

// Preview limit (B38): per address only, there is no person before sign in. B52 numbers.
const PREVIEW_WINDOW_MS = 15 * 60 * 1000;
const PREVIEW_TRIES_PER_IP = 30;

// Invite emails go out in our name to an address the owner types, so a business can't use us to
// spam (B477). Per address over all businesses.
const EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;
const EMAILS_PER_BUSINESS = 20;
const EMAILS_PER_ADDRESS = 3;

const usedMessage = "This invite was already used. The tech is on your team";
const noInviteMessage = "This invite is not pending any more";
const deadLinkMessage = "This invite link no longer works. Ask the owner for a new one";

const alreadyMember = (body: InviteContact) =>
  conflict(
    "already_member",
    `This ${body.email === undefined ? "phone" : "email"} is already in your team`,
  );

export function mountInviteRoutes(app: Hono<AppEnv>, deps: InviteRouteDeps) {
  /** Counts one invite email, before anything is saved. Throws 429 when a day's emails are used. */
  async function countEmail(
    c: Context<AppEnv>,
    body: { businessId: string; channel?: string | undefined; email?: string | undefined },
  ) {
    if (body.channel !== "email" || body.email === undefined) return;
    const windowMs = EMAIL_WINDOW_MS;
    const full = await deps.rateLimits.take([
      {
        name: "invite_email_per_business",
        key: body.businessId,
        limit: EMAILS_PER_BUSINESS,
        windowMs,
      },
      { name: "invite_email_per_address", key: body.email, limit: EMAILS_PER_ADDRESS, windowMs },
    ]);
    if (!full) return;
    c.get("logger").warn("invite email refused: too many today", { limit: full.name });
    throw rateLimited(full.name, retryAfterSeconds(full.waitMs));
  }

  mountRoute(app, createInviteRoute, async ({ caller, body, c }) => {
    assertCan(caller, body.businessId, "team.manage");
    await countEmail(c, body);
    const result = await deps.createInvite(caller.userId, body);
    if (result.ok) return result.value;
    throw alreadyMember(body);
  });

  mountRoute(app, listInvitesRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "team.manage");
    return deps.listInvites(caller.userId, query.businessId);
  });

  mountRoute(app, resendInviteRoute, async ({ caller, params, body, c }) => {
    const { businessId, ...contact } = body;
    assertCan(caller, businessId, "team.manage");
    await countEmail(c, body);
    const result = await deps.resendInvite(caller.userId, businessId, params.inviteId, contact);
    if (result.ok) return result.value;
    if (result.error === "invite_used") throw conflict("invite_used", usedMessage);
    if (result.error === "already_member") throw alreadyMember(contact);
    throw notFound("not_found", noInviteMessage);
  });

  mountRoute(app, cancelInviteRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.cancelInvite(caller.userId, body.businessId, params.inviteId);
    if (result.ok) return;
    if (result.error === "invite_used") throw conflict("invite_used", usedMessage);
    throw notFound("not_found", noInviteMessage);
  });

  // public: the Invitation screen names the business before sign in. One 404 for every dead link.
  // No known address: every such call shares the UNKNOWN_IP key, so it is still limited. No
  // person to fall back on here, and an open preview would let anyone guess tokens.
  mountRoute(app, previewInviteRoute, async ({ body, c }) => {
    const ip = clientIp(c, deps.trustedProxyCount);
    const limit = await deps.rateLimits.take([
      { name: "preview_per_ip", key: ip, limit: PREVIEW_TRIES_PER_IP, windowMs: PREVIEW_WINDOW_MS },
    ]);
    if (limit) {
      c.get("logger").warn("invite preview refused: too many tries", { limit: limit.name });
      throw rateLimited();
    }
    const result = await deps.previewInvite(body.token);
    if (result.ok) return result.value;
    throw notFound("invite_not_found", deadLinkMessage);
  });

  // signed_in: the tech has no business yet. Neither error names the business.
  mountRoute(app, joinInviteRoute, async ({ caller, body, c }) => {
    // A refused address never spends the person's tries, and the other way round.
    // No known address (no header, no socket): one shared key would lock everyone out, so only
    // the person's own limit applies.
    const ip = clientIp(c, deps.trustedProxyCount);
    const windowMs = JOIN_WINDOW_MS;
    const checks: RateLimitCheck[] = [
      { name: "join_per_user", key: caller.userId, limit: JOIN_TRIES_PER_USER, windowMs },
    ];
    // Address first, so its refusal is the one named.
    if (ip !== UNKNOWN_IP)
      checks.unshift({ name: "join_per_ip", key: ip, limit: JOIN_TRIES_PER_IP, windowMs });
    const limit = await deps.rateLimits.take(checks);
    if (limit) {
      c.get("logger").warn("join refused: too many tries", { limit: limit.name });
      throw rateLimited();
    }
    const result = await deps.joinInvite(caller.userId, body.token);
    if (result.ok) return result.value;
    if (result.error === "invite_expired") {
      throw conflict(
        "invite_expired",
        "This invite expired or was replaced. Ask the business for a new one",
      );
    }
    throw notFound("invite_not_found", deadLinkMessage);
  });
}
