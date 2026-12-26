// See, change and end the connections of a business or a person.
import type { Connection, Integration } from "@jovi/shared";
import { failureReason } from "../../../platform/errors";
import type { Logger } from "../../../platform/logger";
import type { AppEntry } from "../domain/app-entry";
import type { CallerConnections, SecretBox } from "./ports";

interface ManageDeps {
  /** The apps offered here now. */
  apps: ReadonlyMap<string, AppEntry>;
  /** Those and the ones switched off. */
  known: ReadonlyMap<string, AppEntry>;
  connections: CallerConnections;
  box: SecretBox;
  logger: Logger;
}

/** Characters. Under the column's check, for any alphabet. */
const MAX_SETTINGS = 4000;

export function manageUseCases({ apps, known, connections, box, logger }: ManageDeps) {
  return {
    /** Null: not in the business. Someone without business.manage sees only apps for a person. */
    list: async (userId: string, businessId: string): Promise<Integration[] | null> => {
      const seen = await connections.list(userId, businessId);
      if (!seen) return null;
      return [...apps.values()]
        .filter((entry) => entry.account === "person" || seen.manages)
        .map(({ id, name, group, account, does, connector }) => ({
          id,
          name,
          group,
          account,
          does,
          connectBy: connector.connectBy,
          connections: seen.connections.filter((connection) => connection.app === id),
        }));
    },

    changeSettings: async (
      userId: string,
      businessId: string,
      connectionId: string,
      settings: Record<string, string>,
    ): Promise<
      { ok: true; connection: Connection } | { ok: false; error: "not_found" | "bad_settings" }
    > => {
      const provider = await connections.providerOf(userId, businessId, connectionId);
      const entry = provider === null ? undefined : apps.get(provider);
      if (!entry) return { ok: false, error: "not_found" };
      const checked = entry.settings.safeParse(settings);
      const tooBig = JSON.stringify(settings).length > MAX_SETTINGS;
      if (!checked.success || tooBig) return { ok: false, error: "bad_settings" };
      const saved = await connections.saveSettings(userId, businessId, connectionId, checked.data);
      return saved ? { ok: true, connection: saved } : { ok: false, error: "not_found" };
    },

    /** The secret is gone from here first; then the app is asked to end it, best effort. An app that
     * is off can be disconnected too. */
    disconnect: async (
      userId: string,
      businessId: string,
      connectionId: string,
    ): Promise<boolean> => {
      const ended = await connections.disconnect(userId, businessId, connectionId);
      if (!ended) return false;
      const connector = known.get(ended.owner.provider)?.connector;
      if (!connector?.revoke || !ended.sealedSecret) return true;
      try {
        const opened = box.open(ended.owner, ended.sealedSecret);
        if (!opened) throw new Error("the secret does not open");
        await connector.revoke(opened.secret);
      } catch (error) {
        logger.warn("the app did not end the access of a disconnected account", {
          app: ended.owner.provider,
          connectionId,
          reason: failureReason(error),
        });
      }
      return true;
    },
  };
}
