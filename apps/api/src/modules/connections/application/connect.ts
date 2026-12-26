// Connect an app: start and finish a sign in at the app, or check a pasted key. The app is always
// called with no transaction open. Spec: agent-os/specs/2026-12-26-2100-integration-base
import { createHash, randomBytes } from "node:crypto";
import type { Connection } from "@jovi/shared";
import { ConnectRefused } from "../../../platform/connect-failure";
import { failureReason } from "../../../platform/errors";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { type RateLimits, retryAfterSeconds } from "../../../platform/rate-limit";
import type { AppEntry, GrantedAccount } from "../domain/app-entry";
import type { AppScope, CallerConnections, Refusal, SecretBox } from "./ports";

// A technical default: nobody connects 20 accounts an hour by hand, and each try may call the vendor.
const TRIES_PER_USER = 20;
const TRIES_WINDOW_MS = 60 * 60_000;
/** As the column's check. */
const MAX_LABEL = 200;

/** The caller, the business and the app's id from the path. */
export interface ConnectRequest {
  userId: string;
  businessId: string;
  appId: string;
}

export type TooMany = {
  ok: false;
  error: "rate_limited";
  limit: string;
  retryAfterSeconds: number;
};
export type StartAnswer = { ok: true; url: string } | { ok: false; error: Refusal } | TooMany;
export type ConnectAnswer =
  | { ok: true; connection: Connection }
  | {
      ok: false;
      error:
        | Refusal
        | "connect_expired"
        | "already_connected"
        | "connect_refused"
        | "app_unavailable";
    }
  | TooMany;

interface ConnectDeps {
  apps: ReadonlyMap<string, AppEntry>;
  connections: CallerConnections;
  box: SecretBox;
  rateLimits: RateLimits;
  logger: Logger;
  errorReporter: ErrorReporter;
  /** Where the app sends the person back after the sign in. */
  returnUrl: string;
}

const hashOf = (state: string) => createHash("sha256").update(state).digest();

const scopeOf = (request: ConnectRequest, entry: AppEntry): AppScope => ({
  businessId: request.businessId,
  provider: entry.id,
  personal: entry.account === "person",
  feature: entry.feature ?? null,
});

/** The half-done sign in is sealed for this person and app, so its verifier opens nowhere else. */
const signInOwner = ({ businessId, userId, appId }: ConnectRequest) => ({
  businessId,
  userId,
  provider: appId,
  vendorAccountId: "sign_in",
});

export function connectUseCases(deps: ConnectDeps) {
  const { apps, connections, box, rateLimits, returnUrl } = deps;

  const takeTry = async (userId: string): Promise<TooMany | null> => {
    const full = await rateLimits.take([
      {
        name: "connect_per_user",
        key: userId,
        limit: TRIES_PER_USER,
        windowMs: TRIES_WINDOW_MS,
      },
    ]);
    if (!full) return null;
    return {
      ok: false,
      error: "rate_limited",
      limit: full.name,
      retryAfterSeconds: retryAfterSeconds(full.waitMs),
    };
  };

  /** Asks the app, then saves the account it answers. */
  const connect = async (
    request: ConnectRequest,
    entry: AppEntry,
    ask: () => Promise<GrantedAccount>,
  ): Promise<ConnectAnswer> => {
    let account: GrantedAccount;
    try {
      account = await ask();
    } catch (error) {
      if (error instanceof ConnectRefused) return { ok: false, error: "connect_refused" };
      const fields = { app: entry.id, businessId: request.businessId };
      // The reason only: a vendor's error text can hold the key.
      deps.logger.error("connecting an app failed", { ...fields, reason: failureReason(error) });
      deps.errorReporter.capture(new Error("connecting an app failed"), fields);
      return { ok: false, error: "app_unavailable" };
    }
    const scope = scopeOf(request, entry);
    const saved = await connections.save(request.userId, scope, {
      vendorAccountId: account.vendorAccountId,
      sharedAddress: entry.sharedAddress,
      label: account.label?.slice(0, MAX_LABEL) || null,
      scopes: account.scopes,
      sealedSecret: box.seal(
        {
          businessId: request.businessId,
          userId: scope.personal ? request.userId : null,
          provider: entry.id,
          vendorAccountId: account.vendorAccountId,
        },
        account.secret,
      ),
      expiresAt: account.expiresAt,
    });
    // Not saved: the new access is dropped, not ended at the app. Ending it there could also end the
    // one that works already, as many apps keep one access per account.
    return saved.outcome === "saved"
      ? { ok: true, connection: saved.connection }
      : { ok: false, error: saved.outcome };
  };

  return {
    start: async (request: ConnectRequest): Promise<StartAnswer> => {
      const entry = apps.get(request.appId);
      if (entry?.connector.connectBy !== "sign_in") return { ok: false, error: "not_found" };
      const tooMany = await takeTry(request.userId);
      if (tooMany) return tooMany;
      const state = randomBytes(32).toString("base64url");
      const verifier = randomBytes(32).toString("base64url");
      const started = await connections.startSignIn(request.userId, scopeOf(request, entry), {
        stateHash: hashOf(state),
        sealedVerifier: box.seal(signInOwner(request), { access: verifier }),
      });
      if (started !== "started") return { ok: false, error: started };
      const challenge = hashOf(verifier).toString("base64url");
      return { ok: true, url: entry.connector.signInUrl({ state, challenge, returnUrl }) };
    },

    finish: async (
      request: ConnectRequest,
      { state, code }: { state: string; code: string },
    ): Promise<ConnectAnswer> => {
      const entry = apps.get(request.appId);
      const connector = entry?.connector;
      if (!entry || connector?.connectBy !== "sign_in") return { ok: false, error: "not_found" };
      const taken = await connections.takeSignIn(
        request.userId,
        scopeOf(request, entry),
        hashOf(state),
      );
      if (taken.outcome !== "taken") return { ok: false, error: taken.outcome };
      const opened = box.open(signInOwner(request), taken.sealedVerifier);
      // The sealing key was changed in these 10 minutes: they sign in once more.
      if (!opened) return { ok: false, error: "connect_expired" };
      return connect(request, entry, () =>
        connector.exchange({ code, verifier: opened.secret.access, returnUrl }),
      );
    },

    connectKey: async (
      request: ConnectRequest,
      input: { key: string; user?: string | undefined },
    ): Promise<ConnectAnswer> => {
      const entry = apps.get(request.appId);
      const connector = entry?.connector;
      if (!entry || !connector || connector.connectBy === "sign_in") {
        return { ok: false, error: "not_found" };
      }
      // Rights and plan first: then a key is never sent to the app for nothing and spends no try.
      const no = await connections.refusal(request.userId, scopeOf(request, entry));
      if (no) return { ok: false, error: no };
      const tooMany = await takeTry(request.userId);
      if (tooMany) return tooMany;
      if (connector.connectBy === "user_and_password" && !input.user) {
        return { ok: false, error: "connect_refused" };
      }
      return connect(request, entry, () => connector.check(input));
    },
  };
}
