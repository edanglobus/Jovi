// What the connections use cases need from the outside. Adapters implement these.
import type { Connection } from "@jovi/shared";
import type { ConnectionSecret, SecretOwner } from "../domain/secret";

/** The app as the database needs to know it, to check the caller's live rights and the plan. */
export interface AppScope {
  businessId: string;
  provider: string;
  /** A person's own account, not the business's. */
  personal: boolean;
  feature: string | null;
}

export type Refusal = "not_found" | "feature_off";

export interface NewAccount {
  vendorAccountId: string;
  sharedAddress: boolean;
  label: string | null;
  scopes: readonly string[];
  sealedSecret: string;
  expiresAt: string | null;
}

export interface OpenConnection {
  id: string;
  status: "active" | "broken" | "disconnected";
  owner: SecretOwner;
  settings: Record<string, string>;
  /** Null once broken or disconnected. */
  sealedSecret: string | null;
  secretVersion: number;
  expiresAt: string | null;
}

/** As the caller: the database checks their live rights in each call. */
export interface CallerConnections {
  /** Null: not in the business. */
  list(
    userId: string,
    businessId: string,
  ): Promise<{ manages: boolean; connections: Connection[] } | null>;
  /** Null: may connect it. Asked before a pasted key is sent to the app. */
  refusal(userId: string, scope: AppScope): Promise<Refusal | null>;
  startSignIn(
    userId: string,
    scope: AppScope,
    signIn: { stateHash: Buffer; sealedVerifier: string },
  ): Promise<"started" | Refusal>;
  /** Single use: the sign in is gone after this, whatever comes next. */
  takeSignIn(
    userId: string,
    scope: AppScope,
    stateHash: Buffer,
  ): Promise<
    { outcome: "taken"; sealedVerifier: string } | { outcome: Refusal | "connect_expired" }
  >;
  save(
    userId: string,
    scope: AppScope,
    account: NewAccount,
  ): Promise<
    { outcome: "saved"; connection: Connection } | { outcome: Refusal | "already_connected" }
  >;
  /** The app of a connection the caller may change, or null. */
  providerOf(userId: string, businessId: string, connectionId: string): Promise<string | null>;
  saveSettings(
    userId: string,
    businessId: string,
    connectionId: string,
    settings: Record<string, string>,
  ): Promise<Connection | null>;
  /** Deletes the secret here and answers it, so the app can be asked to end it too. Null: not theirs. */
  disconnect(
    userId: string,
    businessId: string,
    connectionId: string,
  ): Promise<{ owner: SecretOwner; sealedSecret: string | null } | null>;
}

/** With no caller: background work only. `version` is the secret the work was done with; a newer one
 * is never overwritten or marked broken. */
export interface WorkingConnections {
  open(connectionId: string): Promise<OpenConnection | null>;
  /** True for the only one who may renew now. The hold ends by itself after 30 seconds. */
  claimRenewal(connectionId: string, version: number): Promise<boolean>;
  saveRenewal(
    connectionId: string,
    version: number,
    renewed: { sealedSecret: string; expiresAt: string | null },
  ): Promise<boolean>;
  /** The same secret sealed with the first key. Does nothing when the row has moved on. */
  reseal(connectionId: string, oldSealed: string, newSealed: string): Promise<void>;
  stopRenewal(connectionId: string, version: number): Promise<void>;
  markBroken(connectionId: string, version: number, reason: string): Promise<boolean>;
  markOk(connectionId: string): Promise<void>;
}

/** Seals what the database must never hold readable. `open` answers null for a value sealed for
 * another owner, or with a key we don't have. */
export interface SecretBox {
  seal(owner: SecretOwner, secret: ConnectionSecret): string;
  open(owner: SecretOwner, sealed: string): { secret: ConnectionSecret; oldKey: boolean } | null;
}
