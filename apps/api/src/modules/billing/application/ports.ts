// What the billing use cases need from the outside. Adapters implement these.
import type {
  AdminBusiness,
  AdminBusinessRow,
  AdminChange,
  AdminPlan,
  AdminSwitch,
  PaidFeature,
} from "@jovi/shared";
import type { Caller } from "../../../platform/http";
import type { SavedChange } from "../domain/admin-change";

/** A plain text email to our own people: no html, no unsubscribe link. */
export interface OpsEmailMessage {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}

/** The email port (integrations/email EmailSender), wrapped by outsideTransaction. */
export interface EmailPort {
  send(message: OpsEmailMessage): Promise<unknown>;
}

/** A row of the history. `at` is the database's own text, for the cursor. */
export interface ChangeRow {
  at: string;
  id: string;
  value: AdminChange;
}

/** Open businesses, highest cost first. `rows`: how many to read. */
export interface BusinessesAsk {
  q: string | null;
  after: { costMicros: number; id: string } | null;
  rows: number;
}
export interface BusinessesAnswer {
  items: AdminBusinessRow[];
  newMonthAt: string;
  totals: {
    costMicros: number;
    features: { key: PaidFeature; used: number; businessesOn: number }[];
    nearLimit: { count: number; names: string[] };
  };
}

/** One business with its newest changes. */
export interface BusinessRead {
  business: Omit<AdminBusiness, "changes">;
  changes: ChangeRow[];
}

export interface OwnFeature {
  choice: "plan" | "on" | "off";
  monthLimit: number | null;
  endsAt: string | null;
}
export interface PlanWrite {
  businessId: string;
  plan: string;
  reason: string;
  seen: string;
}
export interface FeatureWrite {
  businessId: string;
  feature: PaidFeature;
  wish: OwnFeature;
  reason: string;
  seen: OwnFeature;
}
export type WriteRefusal =
  | "not_found"
  | "changed_since"
  | "limit_needed"
  | "no_limit_here"
  | "unknown_plan";
/** `saved` comes with the business as it is after it, read in the same transaction. */
export type WriteAnswer = { outcome: "saved"; read: BusinessRead } | { outcome: WriteRefusal };

/** What a plan gives, as the admin sees and saves it (B848). */
export interface PlanValue extends Pick<AdminPlan, "name" | "visible" | "priceCents"> {
  features: Pick<AdminPlan["features"][number], "key" | "on" | "monthLimit">[];
}
export interface PlanEdit {
  plan: string;
  wish: PlanValue;
  reason: string;
  seen: PlanValue;
}
export type PlanRefusal =
  | { outcome: "not_found" | "changed_since" | "limit_needed" }
  /** A month's limit on a feature that is only counted. */
  | { outcome: "no_limit_here"; feature: string };
export type PlanAnswer = { outcome: "saved"; plans: AdminPlan[] } | PlanRefusal;

export interface SwitchValue {
  paused: boolean;
  dayLimit: number | null;
}
export interface SwitchEdit {
  feature: PaidFeature;
  wish: SwitchValue;
  reason: string;
  seen: SwitchValue;
}
/** Every switch. `newDayAt`: when today's counts start again at 0. */
export interface Switches {
  newDayAt: string;
  features: AdminSwitch[];
}
export type SwitchRefusal =
  | "not_found"
  | "changed_since"
  | "no_limit_here"
  | "day_limit_needed"
  | "day_limit_too_high";
export type SwitchAnswer = { outcome: "saved"; switches: Switches } | { outcome: SwitchRefusal };

/** The admin page's side of the database. Each call checks the admin and their code by itself. */
export interface AdminRepo {
  businesses(caller: Caller, ask: BusinessesAsk): Promise<BusinessesAnswer>;
  /** Null: closed or unknown. `changeRows`: how many of its newest changes to read. */
  business(caller: Caller, businessId: string, changeRows: number): Promise<BusinessRead | null>;
  setPlan(caller: Caller, write: PlanWrite, changeRows: number): Promise<WriteAnswer>;
  setFeature(caller: Caller, write: FeatureWrite, changeRows: number): Promise<WriteAnswer>;
  plans(caller: Caller): Promise<AdminPlan[]>;
  /** For every business on the plan. */
  editPlan(caller: Caller, edit: PlanEdit): Promise<PlanAnswer>;
  switches(caller: Caller): Promise<Switches>;
  /** For every business. */
  editSwitch(caller: Caller, edit: SwitchEdit): Promise<SwitchAnswer>;
  changes(
    caller: Caller,
    ask: { businessId: string | null; before: { at: string; id: string } | null; rows: number },
  ): Promise<ChangeRow[]>;
}

/** One admin's email about one change. The reason is not in it. */
export interface ChangeEmailFacts extends SavedChange {
  /** The admin's login email. */
  email: string | null;
  /** The login email of who changed it. */
  by: string | null;
  /** Never changes, so it finds the login also after its email changed. */
  byId: string;
  /** The first login email they had before, and until when. Kept 30 days (B853). */
  byOld: { email: string; until: string } | null;
  at: string;
  business: string | null;
}
export interface ChangeEmails {
  /** Null: no such change, or this person may not open the admin page any more. */
  facts(changeId: string, adminId: string): Promise<ChangeEmailFacts | null>;
}

/** Null: no login email. */
export interface AdminAddress {
  id: string;
  email: string | null;
}
export interface AdminEmails {
  /** Everyone who may open the admin page now. */
  all(): Promise<AdminAddress[]>;
}
