// Gives background work a secret that works now: renewed in time, by one caller at a time, and saved
// before it is used. Spec: agent-os/specs/2026-12-26-2100-integration-base (section 4)
import { AccessGone } from "../../../platform/connect-failure";
import type { Logger } from "../../../platform/logger";
import type { AppEntry, GrantedAccess } from "../domain/app-entry";
import { type ConnectionSecret, needsRenewal } from "../domain/secret";
import type { OpenConnection, SecretBox, WorkingConnections } from "./ports";

// Another caller renews: look again this often, for longer than one renewal call may take (10 s).
const LOOK_AGAIN_MS = 250;
const LOOKS = 60;
const SAVE_TRIES = 3;

export interface UsableAccount {
  connectionId: string;
  businessId: string;
  /** Null: the whole business's account. */
  userId: string | null;
  vendorAccountId: string;
  settings: Record<string, string>;
  secret: ConnectionSecret;
}

export type UseAnswer<T> =
  | { ok: true; value: T }
  /** `not_connected`: end the work. `app_off`: switched off here for now, so let the work wait. */
  | { ok: false; reason: "not_connected" | "app_off" };

interface Ready {
  connection: OpenConnection;
  secret: ConnectionSecret;
}

interface UseDeps {
  apps: ReadonlyMap<string, AppEntry>;
  connections: WorkingConnections;
  box: SecretBox;
  logger: Logger;
  sleep: (ms: number) => Promise<void>;
}

export const useConnection = ({ apps, connections, box, logger, sleep }: UseDeps) => {
  const markBroken = async ({ id, secretVersion, owner }: OpenConnection) => {
    if (await connections.markBroken(id, secretVersion, "access_gone")) {
      logger.warn("a connected account lost its access", { app: owner.provider, connectionId: id });
    }
  };

  /** Reads the secret. Null: no working connection. */
  const read = async (id: string) => {
    const connection = await connections.open(id);
    if (connection?.status !== "active" || !connection.sealedSecret) return null;
    const opened = box.open(connection.owner, connection.sealedSecret);
    // Our own key is missing or the row was changed by hand: not the customer's fault, so not broken.
    if (!opened) throw new Error(`the secret of connection ${id} does not open`);
    return { connection, ...opened };
  };

  /** The old renewal key may be spent already, so one lost database call must not lose the new one. */
  const saveRenewed = async (
    ...renewal: Parameters<WorkingConnections["saveRenewal"]>
  ): Promise<boolean> => {
    for (let tries = 1; ; tries++) {
      try {
        return await connections.saveRenewal(...renewal);
      } catch (error) {
        if (tries === SAVE_TRIES) throw error;
        await sleep(LOOK_AGAIN_MS);
      }
    }
  };

  /** Only for the one who holds the renewal. Null: the access is gone, or it was disconnected. */
  const renew = async (
    { connection, secret }: Ready,
    renewAtApp: (secret: ConnectionSecret) => Promise<GrantedAccess>,
  ): Promise<ConnectionSecret | null> => {
    const { id, secretVersion, owner } = connection;
    try {
      const renewed = await renewAtApp(secret);
      return (await saveRenewed(id, secretVersion, {
        sealedSecret: box.seal(owner, renewed.secret),
        expiresAt: renewed.expiresAt,
      }))
        ? renewed.secret
        : null;
    } catch (error) {
      if (error instanceof AccessGone) {
        await markBroken(connection);
        return null;
      }
      await connections.stopRenewal(id, secretVersion);
      throw error;
    }
  };

  /** One look: a working secret, null when there is none, or "again" when the row is moving.
   * `ended`: the version of a secret the app no longer takes, though its time isn't over. */
  const look = async (id: string, entry: AppEntry, ended?: number) => {
    const found = await read(id);
    if (!found) return null;
    const { connection, oldKey } = found;
    const { secretVersion, expiresAt } = connection;
    const renewAtApp = entry.connector.renew;
    if (renewAtApp && (ended === secretVersion || needsRenewal(expiresAt, Date.now()))) {
      if (!(await connections.claimRenewal(id, secretVersion))) return "again" as const;
      const secret = await renew(found, renewAtApp);
      return secret && { connection: { ...connection, secretVersion: secretVersion + 1 }, secret };
    }
    if (oldKey && connection.sealedSecret) {
      const { sealedSecret, owner } = connection;
      await connections.reseal(id, sealedSecret, box.seal(owner, found.secret));
    }
    return found;
  };

  const ready = async (id: string, entry: AppEntry, ended?: number): Promise<Ready | null> => {
    for (let looks = 0; looks < LOOKS; looks++) {
      const seen = await look(id, entry, ended);
      if (seen !== "again") return seen;
      await sleep(LOOK_AGAIN_MS);
    }
    throw new Error(`connection ${id} is still being renewed`);
  };

  /** Runs the call once. "ended": the app no longer takes this secret. */
  const attempt = async <T>(
    { connection, secret }: Ready,
    call: (account: UsableAccount) => Promise<T>,
  ): Promise<{ value: T } | "ended"> => {
    const { businessId, userId, vendorAccountId } = connection.owner;
    const account = { businessId, userId, vendorAccountId, settings: connection.settings, secret };
    try {
      return { value: await call({ connectionId: connection.id, ...account }) };
    } catch (error) {
      if (error instanceof AccessGone) return "ended";
      throw error;
    }
  };

  /**
   * Runs `call` with a working secret. `call` may run twice (the app ended the secret early), so it
   * must do the same thing once when repeated. Throws what `call` throws, but for AccessGone.
   */
  return async <T>(
    connectionId: string,
    call: (account: UsableAccount) => Promise<T>,
  ): Promise<UseAnswer<T>> => {
    const provider = (await connections.open(connectionId))?.owner.provider;
    if (provider === undefined) return { ok: false, reason: "not_connected" };
    const entry = apps.get(provider);
    if (!entry) return { ok: false, reason: "app_off" };

    let now = await ready(connectionId, entry);
    let done = now && (await attempt(now, call));
    if (now && done === "ended" && entry.connector.renew) {
      // Once more with a renewed secret, then it is over.
      now = await ready(connectionId, entry, now.connection.secretVersion);
      done = now && (await attempt(now, call));
    }
    if (now && done === "ended") await markBroken(now.connection);
    if (!done || done === "ended") return { ok: false, reason: "not_connected" };
    await connections.markOk(connectionId);
    return { ok: true, value: done.value };
  };
};
