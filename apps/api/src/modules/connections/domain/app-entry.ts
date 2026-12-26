// One entry per app we can connect to. app.ts gives the list; this module knows no app by name.
import type { AppGroup, Integration, PaidFeature } from "@jovi/shared";
import type { z } from "zod";
import type { ConnectionSecret } from "./secret";

/** What a sign in, a key check or a renewal gives back. */
export interface GrantedAccess {
  secret: ConnectionSecret;
  /** UTC ISO. Null: it doesn't end by itself. */
  expiresAt: string | null;
}

export interface GrantedAccount extends GrantedAccess {
  /** The app's own id of the account, never a name that can change. */
  vendorAccountId: string;
  /** What the person knows it by, like an email or a phone number. */
  label: string | null;
  scopes: readonly string[];
}

interface AnyConnector {
  /** Not set: this app's access needs no renewal. Throws AccessGone when it is over.
   * Gives up by itself within 10 seconds: another caller may renew after 30. */
  renew?(secret: ConnectionSecret): Promise<GrantedAccess>;
  /** Not set: the app has no way to end access from our side. */
  revoke?(secret: ConnectionSecret): Promise<void>;
}

/** OAuth with PKCE. */
export interface SignInConnector extends AnyConnector {
  connectBy: "sign_in";
  signInUrl(input: { state: string; challenge: string; returnUrl: string }): string;
  /** Throws ConnectRefused when the app says no. */
  exchange(input: { code: string; verifier: string; returnUrl: string }): Promise<GrantedAccount>;
}

export interface KeyConnector extends AnyConnector {
  connectBy: "key" | "user_and_password";
  /** One call to the app, so a wrong key is never saved. Throws ConnectRefused when it says no. */
  check(input: { key: string; user?: string | undefined }): Promise<GrantedAccount>;
}

export interface AppEntry {
  /** Lower snake case, like `google_calendar`. Never changed: rows are saved under it. */
  id: string;
  name: string;
  group: AppGroup;
  account: Integration["account"];
  does: Integration["does"];
  /** Unknown names are refused: use z.strictObject. */
  settings: z.ZodType<Record<string, string>>;
  /** The paid feature it needs, if any. */
  feature?: PaidFeature;
  /** True when messages of all its accounts come to one address: an account is then live in one
   * business only, or we could not tell whose a message is. */
  sharedAddress: boolean;
  connector: SignInConnector | KeyConnector;
}

/** Throws on two entries with one id: the second would open the first one's secrets. */
export function appsById(entries: readonly AppEntry[]): ReadonlyMap<string, AppEntry> {
  const apps = new Map(entries.map((entry) => [entry.id, entry]));
  if (apps.size !== entries.length) throw new Error("two connected apps have the same id");
  return apps;
}
