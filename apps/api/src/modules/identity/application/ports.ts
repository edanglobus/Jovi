// What the identity use cases need from the outside. Adapters implement these.
import type {
  AccountDeletion,
  Business,
  BusinessAddress,
  BusinessDetails,
  BusinessSplit,
  ErasedMember,
  GooglePlace,
  Invite,
  InviteChannel,
  InvitePreview,
  JobType,
  Member,
  MemberPercent,
  MyBusiness,
  OutsideTech,
  PastMember,
  PendingInvite,
  TeamMember,
  TimeOff,
  TradePack,
  TradePackKey,
} from "@jovi/shared";

export interface NewBusinessRow {
  id: string;
  name: string;
  timeZone: string;
  defaultTechPercent: number;
  tradePack: TradePackKey;
}

export type CreateBusinessOutcome =
  /** `trade`: the saved one, which may be an earlier try's; null: not known (B537). */
  | { outcome: "created" | "existing"; business: Business; trade: TradePackKey | null }
  | {
      outcome:
        | "id_taken"
        | "phone_not_verified"
        | "unknown_time_zone"
        | "business_limit_reached"
        | "phone_taken";
    };

/** An address as the owner sends it: unit may be left out. */
export type BusinessAddressChange = Omit<BusinessAddress, "unit"> & {
  unit?: string | null | undefined;
};

/** A change of business details: undefined keeps a field, phone or address null clears it. */
export interface BusinessDetailsChange {
  name?: string | undefined;
  phone?: string | null | undefined;
  address?: BusinessAddressChange | null | undefined;
  timeZone?: string | undefined;
  /** B295: saved whole; null clears it; left out: kept. */
  googlePlace?: GooglePlace | null | undefined;
  /** B195: 0 Sunday to 6 Saturday; left out: kept. */
  settleUpWeekday?: number | undefined;
  worksAlone?: boolean | undefined;
  /** B487: 825 is 8.25%; null clears it; left out: kept. */
  taxBasisPoints?: number | null | undefined;
  /** B718: true splits the tax like the price; left out: kept. */
  techSharesTax?: boolean | undefined;
}

export type BusinessDetailsOutcome =
  | { outcome: "found"; business: BusinessDetails }
  | { outcome: "not_found" };

export type UpdateBusinessOutcome =
  | { outcome: "updated"; business: BusinessDetails }
  | {
      outcome:
        | "not_found"
        | "unknown_time_zone"
        | "invalid_name"
        | "invalid_address"
        | "invalid_google_place"
        | "invalid_tax_rate";
    };

export interface BusinessesRepo {
  /** Creates the business owned by the caller, or answers the one they already made. */
  create(userId: string, business: NewBusinessRow): Promise<CreateBusinessOutcome>;
}

export interface BusinessDetailsRepo {
  /** The live business's name, phone, address and time zone (B113). */
  details(userId: string, businessId: string): Promise<BusinessDetailsOutcome>;
  /** Saves the fields sent and answers the whole business (B113). */
  update(
    userId: string,
    businessId: string,
    change: BusinessDetailsChange,
  ): Promise<UpdateBusinessOutcome>;
}

export interface BusinessTimeZoneRepo {
  /** The business time zone for an active member of a live business, else null (B164). */
  timeZone(userId: string, businessId: string): Promise<string | null>;
}

export type BusinessTaxRateOutcome =
  /** Null: the business saved none. */
  { outcome: "found"; taxBasisPoints: number | null } | { outcome: "not_found" };

export interface BusinessTaxRateRepo {
  /** The saved tax rate for who prices jobs (B597); a member without job.close is refused. */
  taxRate(userId: string, businessId: string): Promise<BusinessTaxRateOutcome>;
}

/** The caller's account delete (B323): done, or what blocks it. Nothing changes on a refusal. */
export type DeleteAccountOutcome =
  | { outcome: "deleted"; deletedAt: string; closedBusinessIds: string[] }
  | { outcome: "open_balance" | "started_job" | "code_invalid" };

/** The emailed code check of a delete (B391), run by the repo in the delete's own transaction. */
export interface AccountDeleteCode {
  /** HMAC of the caller's current login email, the only address the code counts for. */
  addressHmac: string;
  isRight(tx: EmailVerifyTx): Promise<boolean>;
}

export interface AccountRepo {
  /** What deleting the caller's account does, per live business (B323). */
  deletion(userId: string): Promise<AccountDeletion>;
  /**
   * Deletes the caller's account with a right emailed code; a repeat answers the first delete
   * without one (B323, B391). `code` null: no login email, so no code can be right.
   */
  delete(userId: string, code: AccountDeleteCode | null): Promise<DeleteAccountOutcome>;
}

export interface MyBusinessesRepo {
  /** The caller's live memberships, by name then id, with the owner flag (B80). */
  list(userId: string): Promise<MyBusiness[]>;
}

/** The jobs module loads job types; identity only asks for it (wired in app.ts). */
export interface JobTypesLoader {
  loadTradePack(userId: string, businessId: string, pack: TradePack): Promise<JobType[]>;
}

/** Where an invite goes: the email for channel `email`, else the phone (the contract checks). */
export interface InviteContact {
  channel?: InviteChannel | undefined;
  phone?: string | undefined;
  email?: string | undefined;
}

export interface NewInviteRow extends InviteContact {
  businessId: string;
  name: string;
  /** Not set: the business's default percent. */
  techPercent?: number | undefined;
}

export type CreateInviteOutcome =
  | { outcome: "created"; invite: Invite; businessName: string }
  | { outcome: "already_member" };

export type JoinInviteOutcome =
  | { outcome: "joined"; business: Business }
  | { outcome: "expired" | "not_found" };

export interface InvitesRepo {
  /** Saves an invite with the token's hash (hex); the token itself never reaches the database. */
  create(userId: string, invite: NewInviteRow, tokenHash: string): Promise<CreateInviteOutcome>;
  /** Adds the caller to the business of the invite with this token hash (hex). */
  /** `ownPhone`: the person's contact phone from now on; null keeps what they have. */
  join(userId: string, tokenHash: string, ownPhone: string | null): Promise<JoinInviteOutcome>;
  /** Business name, invited name, end and time zone of a live invite, before sign in; else null. */
  preview(tokenHash: string): Promise<InvitePreview | null>;
  /** Open invites of the business, newest first; expired ones too. */
  listPending(userId: string, businessId: string): Promise<PendingInvite[]>;
  /** Replaces an open invite with a new one, with this token hash (hex). No contact: the same. */
  resend(
    userId: string,
    businessId: string,
    inviteId: string,
    contact: InviteContact,
    tokenHash: string,
  ): Promise<ResendInviteOutcome>;
  cancel(userId: string, businessId: string, inviteId: string): Promise<CancelInviteOutcome>;
}

export type ResendInviteOutcome =
  | { outcome: "resent"; invite: Invite; businessName: string }
  | { outcome: "used" | "already_member" | "not_found" };

export type CancelInviteOutcome = { outcome: "canceled" | "used" | "not_found" };

export type DisableMemberOutcome =
  | { outcome: "disabled"; member: Member }
  | { outcome: "protected_member" | "not_found" };

export type EnableMemberOutcome =
  | { outcome: "enabled"; member: Member }
  | { outcome: "protected_member" | "not_found" };

export type LeaveBusinessOutcome =
  | { outcome: "left"; member: Member }
  | { outcome: "last_manager" | "not_found" };

export type EraseMemberOutcome =
  | { outcome: "erased"; member: ErasedMember }
  | { outcome: "protected_member" | "member_has_started_job" | "not_found" };

export interface MembersRepo {
  /** Turns off a member; their sessions end only when no other active business is left. */
  disable(userId: string, businessId: string, memberId: string): Promise<DisableMemberOutcome>;
  /** Turns a disabled member back on with the role and percent they had. */
  enable(userId: string, businessId: string, memberId: string): Promise<EnableMemberOutcome>;
  /** Ends the caller's own membership; refused for the last person who can manage it. */
  leave(userId: string, businessId: string): Promise<LeaveBusinessOutcome>;
  /** Erases a person's points and personal fields in the business; a retry answers the first. */
  erase(userId: string, businessId: string, memberId: string): Promise<EraseMemberOutcome>;
  /** Active and disabled members of the business, in team list order. */
  list(userId: string, businessId: string): Promise<TeamMember[]>;
  /** Techs who left on their own, newest left first, erased ones without name or phone. */
  listPast(userId: string, businessId: string): Promise<PastMember[]>;
}

export type AddTimeOffOutcome =
  | { outcome: "saved"; timeOff: TimeOff }
  | { outcome: "not_found" | "overlaps" | "id_taken" };

/** What the team keeps about a person: private notes and days off (B624). */
export interface TeamCareRepo {
  /** Blank clears them. Null: the person is not on the team. */
  setNotes(
    userId: string,
    businessId: string,
    memberId: string,
    notes: string,
  ): Promise<{ userId: string; notes: string | null } | null>;
  /** Null: the person is not on the team. */
  setLocation(
    userId: string,
    businessId: string,
    memberId: string,
    locationOn: boolean,
  ): Promise<{ userId: string; locationOn: boolean } | null>;
  /** Days off that end on `from` or later. */
  listTimeOff(userId: string, businessId: string, from: string): Promise<TimeOff[]>;
  /** The same id with the same days again answers the saved one. */
  addTimeOff(userId: string, businessId: string, timeOff: TimeOff): Promise<AddTimeOffOutcome>;
  removeTimeOff(userId: string, businessId: string, timeOffId: string): Promise<void>;
}

/** Only the fields named change. */
export interface OutsideTechEdit {
  businessId: string;
  techId: string;
  name?: string | undefined;
  phone?: string | undefined;
  techPercent?: number | undefined;
}

export type EditOutsideTechOutcome =
  | { outcome: "saved"; outsideTech: OutsideTech }
  | { outcome: "already_member" | "outside_tech_phone_taken" | "not_found" };

export interface RemoveOutsideTechOutcome {
  outcome: "removed" | "has_open_job" | "open_balance" | "not_found";
}

/** People the business saved with a name and phone and no login (B652). */
export interface OutsideTechsRepo {
  /** Newest first, `rows` at most, older than `beforeId` when it is set. */
  list(
    userId: string,
    page: { businessId: string; beforeId: string | null; rows: number },
  ): Promise<OutsideTech[]>;
  edit(userId: string, edit: OutsideTechEdit): Promise<EditOutsideTechOutcome>;
  /** Erases name and phone for good; jobs and money stay. A repeat answers `removed` too. */
  remove(userId: string, businessId: string, techId: string): Promise<RemoveOutsideTechOutcome>;
}

export type SetMemberPercentOutcome =
  | { outcome: "changed"; member: MemberPercent }
  | { outcome: "not_found" | "invalid_percent" };

export type SetBusinessSplitOutcome =
  | { outcome: "changed"; split: BusinessSplit }
  | { outcome: "not_found" | "invalid_percent" };

export type ReadBusinessSplitOutcome =
  | { outcome: "found"; split: BusinessSplit }
  | { outcome: "not_found" };

export interface SplitPercentsRepo {
  /** Saves a member's own percent; null puts them on the business default. */
  setMemberPercent(
    userId: string,
    businessId: string,
    memberId: string,
    techPercent: number | null,
  ): Promise<SetMemberPercentOutcome>;
  setBusinessSplit(
    userId: string,
    businessId: string,
    defaultTechPercent: number,
  ): Promise<SetBusinessSplitOutcome>;
  /** Reads the business default percent; writes nothing (B254). */
  readBusinessSplit(userId: string, businessId: string): Promise<ReadBusinessSplitOutcome>;
}

/** One SMS login code as stored: phone, address and code only as HMACs (B42). */
export interface SmsCodeRow {
  id: string;
  phoneHmac: string;
  ipHmac: string;
  codeHmac: string;
  wrongTries: number;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  replacedAt: Date | null;
}

export type NewSmsCode = Pick<SmsCodeRow, "phoneHmac" | "ipHmac" | "codeHmac" | "expiresAt"> & {
  createdAt: Date;
};

/** Sends to this address and phone in the last hour, and for everyone since the UTC day began. */
export interface SendCounts {
  byIp: number;
  byPhone: number;
  today: number;
  /** The phone's newest code, for the resend wait. */
  lastToPhoneAt: Date | null;
}

/** Work inside one send: alone across all API instances (Postgres: an advisory lock). */
export interface SmsSendTx {
  /** Deletes code and verify rows made before `before` (no scheduled job needed). */
  deleteOld(before: Date): Promise<void>;
  counts(input: {
    phoneHmac: string;
    ipHmac: string;
    hourAgo: Date;
    dayStart: Date;
  }): Promise<SendCounts>;
  /** Saves the code and marks the phone's earlier unused codes replaced. */
  add(code: NewSmsCode): Promise<void>;
}

/** Work on one phone's newest code, locked until the work ends. Throwing undoes every change.
 * Keep it short: no outside calls inside it. */
export interface SmsVerifyTx {
  newest(): Promise<SmsCodeRow | null>;
  addWrongTry(id: string): Promise<void>;
  /** Spends the code; a right code is claimed this way before the session is minted. */
  markUsed(id: string, at: Date): Promise<void>;
}

export interface SmsCodeStore {
  send<T>(work: (tx: SmsSendTx) => Promise<T>): Promise<T>;
  verify<T>(phoneHmac: string, work: (tx: SmsVerifyTx) => Promise<T>): Promise<T>;
  /** Makes a claimed code unspent again (minting failed), only if it is still that claim. */
  release(id: string, usedAt: Date): Promise<void>;
  /** Counts the address's verify calls since `since`; under `limit`, records this one too. */
  tryVerifyCall(ipHmac: string, now: Date, since: Date, limit: number): Promise<boolean>;
  /**
   * One login row per minted session, not tied to a business (B229): user id, method and, when
   * the app sent one, the HMAC of its device id (B262; a new device notifies the person).
   */
  recordLogin(userId: string, method: LoginMethod, deviceHmac: string | null): Promise<void>;
}

/** How a person proved who they are, as the login log names it. */
export type LoginMethod = "sms_code" | "sign_up" | "password_reset" | "password";

/** The SMS port, as identity uses it (wired in index.ts). */
export interface SmsSender {
  send(message: { to: string; body: string }): Promise<unknown>;
}

/** A Supabase token pair as the session port answers it. */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

/** The session port (integrations/auth-session), as identity uses it. */
export interface LoginSessions {
  ensurePhoneUser(phone: string): Promise<string | null>;
  /** A new Supabase user with only a placeholder email (B132); the login email stays ours. */
  ensureEmailUser(): Promise<string>;
  /** Its error may be a `MintFailure`: once marked, Supabase may have issued the session. */
  mint(userId: string): Promise<TokenPair>;
  /** Deletes a Supabase user a sign up made but saved no account for (B132). Throws when Auth is down. */
  removeUser(userId: string): Promise<void>;
  /** Rotates a refresh token (B118); "ended" when Supabase refuses it, throws when Auth is down. */
  refresh(
    refreshToken: string,
  ): Promise<{ session: TokenPair; userId: string; sessionId: string } | "ended">;
  /** Ends this access token's session only. Throws when Auth is down. */
  logOut(accessToken: string): Promise<void>;
}

/** A failed mint's error, as identity reads it: set once the session issue request was sent. */
export interface MintFailure {
  readonly sessionMayExist?: true;
}

/** The two definer functions on `auth.sessions.not_after` (B118). */
export interface WebSessionStore {
  /** Caps the user's session at log in + 30 days and answers the cap; null when no such session. */
  remember(sessionId: string, userId: string): Promise<Date | null>;
  /** The user's session's cap; null when it is gone, not this user's or never remembered. */
  endsAt(sessionId: string, userId: string): Promise<Date | null>;
}

/** Keyed HMACs of phones, addresses and codes (adapters/crypto/limits-hmac.ts). */
export interface LimitsHmac {
  /**
   * "name": a typed login name, trimmed and lower case, for the password lockout (B37).
   * "account": a person's user id, their one lockout key for every name (B274).
   */
  (kind: "phone" | "email" | "ip" | "code" | "device" | "name" | "account", value: string): string;
  /** Two hex HMACs, compared in constant time. */
  same(a: string, b: string): boolean;
}

// Log in without SMS (B132, spec 2026-12-15-0510-login-without-sms).

/** What an emailed code may do: only that, and only for the address it was sent to. */
export type EmailCodePurpose = "sign_up" | "password_reset" | "email_change" | "account_delete";

/** One emailed code request as stored: address, IP and code only as HMACs. */
export interface EmailCodeRow {
  id: string;
  purpose: EmailCodePurpose;
  addressHmac: string;
  ipHmac: string;
  /** null: the request counted, but no code went out (unknown name, or already an account). */
  codeHmac: string | null;
  wrongTries: number;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  replacedAt: Date | null;
  /** The person of an email change (B37) or account delete (B391) code: only they can use it. */
  userId?: string | null;
}

export type NewEmailCode = Pick<
  EmailCodeRow,
  "purpose" | "addressHmac" | "ipHmac" | "codeHmac" | "createdAt" | "expiresAt" | "userId"
>;

/**
 * Requests in the last hour from this IP (every purpose) and for this address (one purpose), and
 * for everyone today (UTC, every purpose).
 */
export interface EmailSendCounts {
  byIp: number;
  byAddress: number;
  today: number;
  /** The address's newest request of the purpose, for the resend wait. */
  lastToAddressAt: Date | null;
}

/** Work inside one send: alone across all API instances (Postgres: an advisory lock). */
export interface EmailSendTx {
  deleteOld(before: Date): Promise<void>;
  counts(input: {
    purpose: EmailCodePurpose;
    addressHmac: string;
    ipHmac: string;
    hourAgo: Date;
    dayStart: Date;
  }): Promise<EmailSendCounts>;
  /** Saves the request and marks the address's earlier open codes of its purpose replaced. */
  add(code: NewEmailCode): Promise<void>;
}

/** Work on one address's newest row of one purpose, locked until the work ends. */
export interface EmailVerifyTx {
  newest(): Promise<EmailCodeRow | null>;
  addWrongTry(id: string): Promise<void>;
  markUsed(id: string, at: Date): Promise<void>;
}

export interface EmailCodeStore {
  send<T>(work: (tx: EmailSendTx) => Promise<T>): Promise<T>;
  /** The newest row of the purpose for the address and person (`userId`, codes bound to one only). */
  verify<T>(
    purpose: EmailCodePurpose,
    addressHmac: string,
    work: (tx: EmailVerifyTx) => Promise<T>,
    userId?: string,
  ): Promise<T>;
  /** Makes a claimed code unspent again (minting failed), only if it is still that claim. */
  release(id: string, usedAt: Date): Promise<void>;
  /** Counts the IP's verify calls since `since`; under `limit`, records this one too. */
  tryVerifyCall(ipHmac: string, now: Date, since: Date, limit: number): Promise<boolean>;
}

export interface NewAccount {
  userId: string;
  email: string;
  passwordHash: string;
  name: string;
  /** Contact phone, E.164, or null. */
  phone: string | null;
}

/** The proven login email and password hash of each person (identity.user_logins). */
export interface UserLoginStore {
  /** The live person who logs in with this (lower case) email, or null. */
  userIdByEmail(email: string): Promise<string | null>;
  /** True when any person, live or removed, has this (lower case) login email: it stays unique. */
  emailTaken(email: string): Promise<boolean>;
  /** Saves the person, their login and the `sign_up` login row; "taken" saves nothing. */
  createAccount(account: NewAccount): Promise<"created" | "taken">;
  /**
   * Saves the new hash and the `password_reset` login row, ends every session of the person and
   * clears the lockout of these lock keys (B37, B274); false when the login is gone. The login
   * row keeps the device HMAC (B281), null when the reset sent no device id.
   */
  savePassword(
    userId: string,
    passwordHash: string,
    nameHmacs: string[],
    deviceHmac: string | null,
  ): Promise<boolean>;
  /** The live person with this (lower case) username, or null (B37). */
  userIdByUsername(username: string): Promise<string | null>;
  /** The live person's login, or null. */
  loginOf(userId: string): Promise<UserLogin | null>;
  /** The caller's own name, trimmed; null when they never gave one (B483). */
  nameOf(userId: string): Promise<string | null>;
  /** The caller's own contact phone; null when they gave none. */
  phoneOf(userId: string): Promise<string | null>;
  /**
   * Saves a username with its reserved HMAC, ends the person's other sessions (all but
   * `keepSession`) and writes an audit row with no values. "taken": someone else has or had it
   * (the person may take back their own old name).
   */
  saveUsername(
    userId: string,
    username: string,
    reservedHmac: string,
    keepSession: string | null,
  ): Promise<"saved" | "taken" | "gone">;
  /** Saves a new hash, ends the other sessions, audit row with no values; false when gone. */
  changePassword(
    userId: string,
    passwordHash: string,
    keepSession: string | null,
  ): Promise<boolean>;
  /** Saves a proven new login email, checked free again; same session and audit rules. */
  changeEmail(
    userId: string,
    email: string,
    keepSession: string | null,
  ): Promise<{ outcome: "saved"; oldEmail: string } | { outcome: "taken" | "gone" }>;
  /** The `password` login row, with the device HMAC when the app sent one (B262). */
  recordLogin(userId: string, deviceHmac: string | null): Promise<void>;
}

/** One person's login as Me > Login & security and log in read it (B37). */
export interface UserLogin {
  email: string;
  username: string | null;
  passwordHash: string | null;
}

/** What taking a login try answers: refused, or the rows taken (forgotten when it succeeds). */
export type LoginAttemptTake =
  | { outcome: "ip_limited" | "locked" }
  | { outcome: "taken"; ids: string[] };

/**
 * The password lockout (identity.login_attempts, B37). A "name" is a lock key: an account's or
 * an unknown typed name's HMAC (B274). IPs only as HMACs.
 */
export interface LoginAttemptStore {
  /**
   * Refuses when the IP has `ipLimit` failures since `since`, or any name has `nameLimit`; else
   * takes one failure row per name before the password is checked, so parallel tries can't pass.
   */
  take(input: {
    nameHmacs: string[];
    ipHmac: string;
    at: Date;
    since: Date;
    nameLimit: number;
    ipLimit: number;
  }): Promise<LoginAttemptTake>;
  /** The password was right: these rows were not failures. */
  forget(ids: string[]): Promise<void>;
  /** Clears the lockout of these names (a reset proved the owner). */
  clear(nameHmacs: string[]): Promise<void>;
}

/** Argon2id (adapters/crypto/password-hasher.ts). */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}

/** The leaked-passwords port, as identity uses it. Throws when the lookup fails. */
export interface LeakedPasswordCheck {
  isLeaked(password: string): Promise<boolean>;
}

/** The email port, as identity uses it (wired in index.ts). */
export interface CodeEmailSender {
  send(message: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    senderName?: string;
  }): Promise<unknown>;
}

/** Why a Places search failed (B295): not_allowed is our key or its limits. The last two are the
 * business's plan (B678): it has no address search, or none for now. */
export type BusinessPlaceSearchFailure =
  | "not_allowed"
  | "unavailable"
  | "not_in_plan"
  | "search_off";

export type BusinessPlaceSearchResult =
  | { ok: true; value: GooglePlace[] }
  | { ok: false; error: BusinessPlaceSearchFailure };

/** The live business.manage check before a paid Places search (B29, B295): throws when refused. */
export interface BusinessManageCheck {
  check(userId: string, businessId: string): Promise<void>;
}

/** Google businesses (not street addresses) for the typed text (B295). */
export interface BusinessPlaceSearch {
  /** `by`: who asks, and the business whose plan counts the search (B678). */
  suggest(
    by: { userId: string; businessId: string },
    input: { text: string; sessionToken: string },
  ): Promise<BusinessPlaceSearchResult>;
}
