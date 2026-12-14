// What the identity use cases need from the outside. Adapters implement these.
import type { Business, Invite, JobType, Member, TradePack } from "@jovi/shared";

export interface NewBusinessRow {
  id: string;
  name: string;
  timeZone: string;
  defaultTechPercent: number;
}

export type CreateBusinessOutcome =
  | { outcome: "created" | "existing"; business: Business }
  | {
      outcome:
        | "id_taken"
        | "phone_not_verified"
        | "unknown_time_zone"
        | "business_limit_reached"
        | "phone_taken";
    };

export interface BusinessesRepo {
  /** Creates the business owned by the caller, or answers the one they already made. */
  create(userId: string, business: NewBusinessRow): Promise<CreateBusinessOutcome>;
}

/** The jobs module loads job types; identity only asks for it (wired in app.ts). */
export interface JobTypesLoader {
  loadTradePack(userId: string, businessId: string, pack: TradePack): Promise<JobType[]>;
}

export interface NewInviteRow {
  businessId: string;
  phone: string;
  name: string;
  /** Not set: the business's default percent. */
  techPercent?: number | undefined;
}

export type CreateInviteOutcome =
  | { outcome: "created"; invite: Invite }
  | { outcome: "already_member" };

export type JoinInviteOutcome =
  | { outcome: "joined"; business: Business }
  | { outcome: "expired" | "not_found" };

export interface InvitesRepo {
  /** Saves an invite with the token's hash (hex); the token itself never reaches the database. */
  create(userId: string, invite: NewInviteRow, tokenHash: string): Promise<CreateInviteOutcome>;
  /** Adds the caller to the business of the invite with this token hash (hex). */
  join(userId: string, tokenHash: string): Promise<JoinInviteOutcome>;
}

export type DisableMemberOutcome =
  | { outcome: "disabled"; member: Member }
  | { outcome: "not_technician" | "not_found" };

export interface MembersRepo {
  /** Turns off a tech's membership and ends every session of that person. */
  disable(userId: string, businessId: string, memberId: string): Promise<DisableMemberOutcome>;
}
