// Module: identity. Businesses, users, roles and permissions. Publishes: TechnicianAdded.
// This file is the only public door into the module. Other modules import from here only.
import { randomBytes } from "node:crypto";
import type { CountedMaps } from "../../integrations/maps";
import type { Db } from "../../platform/db";
import type { EmailCap } from "../../platform/email-cap";
import type { TokenVerifier } from "../../platform/http";
import { hashLinkToken, newLinkToken } from "../../platform/link-token";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import type { Limiter, RateLimits } from "../../platform/rate-limit";
import { newEmailCode } from "./adapters/crypto/email-code";
import { createLimitsHmac, newSmsCode } from "./adapters/crypto/limits-hmac";
import { createPasswordHasher } from "./adapters/crypto/password-hasher";
import { createAccountRepo } from "./adapters/db/account.repo";
import { createAdminDoorRepo } from "./adapters/db/admin-door.repo";
import {
  createBusinessDetailsRepo,
  createBusinessManageCheck,
} from "./adapters/db/business-details.repo";
import { createBusinessesRepo } from "./adapters/db/businesses.repo";
import { createMemoryEmailCodeStore } from "./adapters/db/email-codes.memory";
import { createEmailCodesRepo } from "./adapters/db/email-codes.repo";
import { createInvitesRepo } from "./adapters/db/invites.repo";
import { createMemoryLoginAttemptStore } from "./adapters/db/login-attempts.memory";
import { createLoginAttemptsRepo } from "./adapters/db/login-attempts.repo";
import { createMembersRepo } from "./adapters/db/members.repo";
import { createMyBusinessesRepo } from "./adapters/db/my-businesses.repo";
import { createOutsideTechsRepo } from "./adapters/db/outside-techs.repo";
import { createMemorySmsCodeStore } from "./adapters/db/sms-codes.memory";
import { createSmsCodesRepo } from "./adapters/db/sms-codes.repo";
import { createSplitPercentsRepo } from "./adapters/db/split-percents.repo";
import { createTeamCareRepo } from "./adapters/db/team-care.repo";
import { createMemoryUserLoginStore } from "./adapters/db/user-logins.memory";
import { createUserLoginsRepo } from "./adapters/db/user-logins.repo";
import { createWebSessionsRepo } from "./adapters/db/web-sessions.repo";
import { mountIdentityRoutes } from "./adapters/http/identity.routes";
import { createBusinessPlaceSearch } from "./adapters/maps/business-place-search";
import {
  getBusinessDetails,
  getBusinessTaxRate,
  getBusinessTimeZone,
  updateBusinessDetails,
} from "./application/business-details";
import { suggestBusinessPlaces } from "./application/business-places";
import { createBusiness } from "./application/create-business";
import {
  deleteMyAccount,
  getAccountDeletion,
  requestAccountDeletionCode,
} from "./application/delete-account";
import {
  confirmPasswordReset,
  realSleep,
  requestPasswordReset,
  requestSignUpCode,
  signUp,
} from "./application/email-codes";
import {
  cancelInvite,
  createInvite,
  joinInvite,
  listInvites,
  previewInvite,
  resendInvite,
} from "./application/invites";
import {
  disableMember,
  enableMember,
  eraseMember,
  leaveBusiness,
  listMembers,
  listPastMembers,
} from "./application/members";
import { listMyBusinesses } from "./application/my-businesses";
import { editOutsideTech, listOutsideTechs, removeOutsideTech } from "./application/outside-techs";
import {
  changePassword,
  confirmEmailChange,
  createReservedHmac,
  getMyLogin,
  logInWithPassword,
  requestEmailChange,
  setUsername,
} from "./application/password-logins";
import type {
  BusinessTimeZoneRepo,
  CodeEmailSender,
  EmailCodeStore,
  JobTypesLoader,
  LeakedPasswordCheck,
  LoginAttemptStore,
  LoginSessions,
  SmsCodeStore,
  SmsSender,
  UserLoginStore,
} from "./application/ports";
import { sendSmsCode, verifySmsCode } from "./application/sms-codes";
import { getBusinessSplit, setBusinessSplit, setMemberPercent } from "./application/split-percents";
import {
  addTimeOff,
  listTimeOff,
  removeTimeOff,
  setMemberLocation,
  setMemberNotes,
} from "./application/team-care";
import { createWebSessions } from "./application/web-sessions";

export type {
  EmailCodeStore,
  JobTypesLoader,
  LeakedPasswordCheck,
  LoginAttemptStore,
  SmsCodeStore,
  UserLoginStore,
};
export {
  createMemoryEmailCodeStore,
  createMemoryLoginAttemptStore,
  createMemorySmsCodeStore,
  createMemoryUserLoginStore,
  createPasswordHasher,
  mountIdentityRoutes,
};

/** The time zone of the member's live business, else null. For what is made before the module (B884). */
export const createBusinessTimeZones = (db: Db): BusinessTimeZoneRepo =>
  createBusinessDetailsRepo(db);

export interface IdentityModuleDeps {
  db: Db;
  jobTypes: JobTypesLoader;
  logger: Logger;
  errorReporter: ErrorReporter;
  sms: SmsSender;
  /** Sign up and reset codes (B132), and invites (B477). */
  email: CodeEmailSender;
  /** Counts invite emails (B467). Never codes: those have a cap of their own. */
  emailCap: EmailCap;
  /**
   * The public web address: invite links open its join page (B477). It is the API's own (ADR 0021).
   * Null when none is set: links open the app.
   */
  webAddress: string | null;
  sessions: LoginSessions;
  /** Not set: the Postgres stores on `db`. */
  emailCodes?: EmailCodeStore | undefined;
  userLogins?: UserLoginStore | undefined;
  /** The password lockout (B37). Not set: the Postgres store on `db`. */
  loginAttempts?: LoginAttemptStore | undefined;
  leakedPasswords: LeakedPasswordCheck;
  /** The waits that hide if an email was sent (B468, B510). Not set: a real timer. */
  sleep?: ((ms: number) => Promise<void>) | undefined;
  /** Not set: the Postgres store on `db`. */
  smsCodes?: SmsCodeStore | undefined;
  trustedProxyCount: number;
  limitsHmacSecret: string;
  /** RESERVED_NAMES_HMAC_SECRET (B37): keys the HMAC of every username ever saved. */
  reservedNamesHmacSecret: string;
  /** Web session start checks the bearer with the app's verifier (B118). */
  verifyToken: TokenVerifier;
  /** Join and web session limits, shared by every API instance (B178). */
  rateLimits: RateLimits;
  /** The Google review link search (B295). */
  maps: CountedMaps;
  /** The per-caller Places limit, the one address search uses (B295). */
  placesLimit: Limiter;
}

export function createIdentityModule(deps: IdentityModuleDeps) {
  const smsCodes = {
    store: deps.smsCodes ?? createSmsCodesRepo(deps.db),
    sms: deps.sms,
    sessions: deps.sessions,
    hmac: createLimitsHmac(deps.limitsHmacSecret),
    newCode: newSmsCode,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
  };
  const sleep = deps.sleep ?? realSleep;
  const emailCodes = {
    store: deps.emailCodes ?? createEmailCodesRepo(deps.db),
    logins: deps.userLogins ?? createUserLoginsRepo(deps.db),
    email: deps.email,
    sessions: deps.sessions,
    hasher: createPasswordHasher(),
    leakedPasswords: deps.leakedPasswords,
    hmac: smsCodes.hmac,
    attempts: deps.loginAttempts ?? createLoginAttemptsRepo(deps.db),
    newCode: newEmailCode,
    rateLimits: deps.rateLimits,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
  };
  const passwordLogins = {
    ...emailCodes,
    emailCap: deps.emailCap,
    sleep,
    reservedHmac: createReservedHmac(deps.reservedNamesHmacSecret),
    // Unknown and locked names are compared against it, so they take as long as a known one.
    dummyHash: emailCodes.hasher.hash(randomBytes(32).toString("hex")),
  };
  const invites = {
    invites: createInvitesRepo(deps.db, deps.rateLimits, deps.emailCap),
    newToken: newLinkToken,
    hashToken: hashLinkToken,
    webAddress: deps.webAddress,
    email: deps.email,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
  };
  const details = { businesses: createBusinessDetailsRepo(deps.db) };
  const account = { account: createAccountRepo(deps.db) };
  const care = { care: createTeamCareRepo(deps.db) };
  const outside = { outsideTechs: createOutsideTechsRepo(deps.db) };
  const percents = { percents: createSplitPercentsRepo(deps.db) };
  return {
    getBusinessDetails: getBusinessDetails(details),
    getBusinessTimeZone: getBusinessTimeZone(details),
    getBusinessTaxRate: getBusinessTaxRate(details),
    updateBusinessDetails: updateBusinessDetails(details),
    suggestBusinessPlaces: suggestBusinessPlaces({
      places: createBusinessPlaceSearch(deps.maps),
      rights: createBusinessManageCheck(deps.db),
    }),
    placesLimit: deps.placesLimit,
    createInvite: createInvite(invites),
    joinInvite: joinInvite(invites),
    listInvites: listInvites(invites),
    previewInvite: previewInvite(invites),
    resendInvite: resendInvite(invites),
    cancelInvite: cancelInvite(invites),
    disableMember: disableMember({ members: createMembersRepo(deps.db) }),
    enableMember: enableMember({ members: createMembersRepo(deps.db) }),
    leaveBusiness: leaveBusiness({ members: createMembersRepo(deps.db) }),
    eraseMember: eraseMember({ members: createMembersRepo(deps.db) }),
    listMembers: listMembers({ members: createMembersRepo(deps.db) }),
    listPastMembers: listPastMembers({ members: createMembersRepo(deps.db) }),
    setMemberNotes: setMemberNotes(care),
    setMemberLocation: setMemberLocation(care),
    listTimeOff: listTimeOff(care),
    addTimeOff: addTimeOff(care),
    removeTimeOff: removeTimeOff(care),
    listOutsideTechs: listOutsideTechs(outside),
    editOutsideTech: editOutsideTech(outside),
    removeOutsideTech: removeOutsideTech(outside),
    listMyBusinesses: listMyBusinesses({ businesses: createMyBusinessesRepo(deps.db) }),
    adminCodeUntil: createAdminDoorRepo(deps.db).codeUntil,
    getAccountDeletion: getAccountDeletion(account),
    requestAccountDeletionCode: requestAccountDeletionCode(emailCodes),
    deleteMyAccount: deleteMyAccount({ ...emailCodes, ...account }),
    setMemberPercent: setMemberPercent(percents),
    setBusinessSplit: setBusinessSplit(percents),
    getBusinessSplit: getBusinessSplit(percents),
    createBusiness: createBusiness({
      businesses: createBusinessesRepo(deps.db),
      jobTypes: deps.jobTypes,
    }),
    sendSmsCode: sendSmsCode(smsCodes),
    verifySmsCode: verifySmsCode(smsCodes),
    requestSignUpCode: requestSignUpCode(emailCodes),
    signUp: signUp(emailCodes),
    requestPasswordReset: requestPasswordReset({ ...emailCodes, sleep }),
    confirmPasswordReset: confirmPasswordReset(emailCodes),
    logInWithPassword: logInWithPassword(passwordLogins),
    getMyLogin: getMyLogin(passwordLogins),
    changePassword: changePassword(passwordLogins),
    requestEmailChange: requestEmailChange(passwordLogins),
    confirmEmailChange: confirmEmailChange(passwordLogins),
    setUsername: setUsername(passwordLogins),
    webSessions: createWebSessions({
      sessions: deps.sessions,
      store: createWebSessionsRepo(deps.db),
      logger: deps.logger,
      now: () => Date.now(),
    }),
    verifyToken: deps.verifyToken,
    trustedProxyCount: deps.trustedProxyCount,
    rateLimits: deps.rateLimits,
  };
}
