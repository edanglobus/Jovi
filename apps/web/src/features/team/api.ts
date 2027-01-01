// The Team page's API calls through the web's typed client. A failure throws its error code.
import {
  addTimeOff,
  cancelInvite,
  disableMember,
  enableMember,
  eraseMember,
  getBoard,
  getCalendar,
  listBalances,
  listInvites,
  listMembers,
  listPastMembers,
  removeTimeOff,
  searchJobs,
  searchJobsTable,
  setMemberNotes,
  setMemberPercent,
  type TimeOff,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import { OPEN_JOB_STATUSES } from "./member";

/** Every query of a business's team sits under this key, so an invite reads all again. */
export const teamKey = (businessId: string | null) => ["team", businessId] as const;

export const readMembers = async (businessId: string) =>
  valueOrThrow(await getApi().call(listMembers, { query: { businessId } }));

/**
 * Memberships are never held (scale-1000.md): read on every open. The API answers `no-store`
 * (people's details stay off the browser disk), so the browser keeps no ETag and this read never
 * gets a 304; the ETag is for clients that keep the tag themselves (B179).
 */
export const membersQuery = (businessId: string) => ({
  queryKey: [...teamKey(businessId), "members"] as const,
  queryFn: () => readMembers(businessId),
  staleTime: 0,
  // Names and phones leave memory with the page.
  gcTime: 0,
});

export const readPastMembers = async (businessId: string) =>
  valueOrThrow(await getApi().call(listPastMembers, { query: { businessId } }));

/** Techs who left on their own (B305): read on every open, as the members. */
export const pastMembersQuery = (businessId: string) => ({
  queryKey: [...teamKey(businessId), "past"] as const,
  queryFn: () => readPastMembers(businessId),
  staleTime: 0,
  gcTime: 0,
});

export const readInvites = async (businessId: string) =>
  valueOrThrow(await getApi().call(listInvites, { query: { businessId } }));

/** Its link stops working (B479). Making and sending again are features/ui's (`useInvite`). */
export const stopInvite = async (businessId: string, inviteId: string) =>
  valueOrThrow(await getApi().call(cancelInvite, { params: { inviteId }, body: { businessId } }));

/** Every tech with entries, with `balance.view_all` (B469). */
export const readBalances = async (businessId: string) =>
  valueOrThrow(await getApi().call(listBalances, { query: { businessId } }));

/** Under ["jobs"]: every job action reads it again. */
export const techsNowKey = (businessId: string | null) =>
  ["jobs", "techs-now", businessId] as const;

/** The board of Today: where each tech is now (B915), with `job.view_all`. */
export const readBoard = async (businessId: string) =>
  valueOrThrow(await getApi().call(getBoard, { query: { businessId } }));

/** Everyone's jobs of a day, for the day line of each row (B958). */
export const readDay = async (businessId: string, day: string) =>
  valueOrThrow(await getApi().call(getCalendar, { query: { businessId, from: day, days: 1 } }));

/** Most jobs of a day the tech panel lists (one page). */
const TODAY_SHOWN = 25;

/** A tech's jobs from `from` to before `to`, with the quote of open ones (B469). */
export const readTechJobs = async (ask: {
  businessId: string;
  techId: string;
  from: string;
  to: string;
}) =>
  valueOrThrow(
    await getApi().call(searchJobsTable, {
      body: {
        businessId: ask.businessId,
        techIds: [ask.techId],
        from: ask.from,
        to: ask.to,
        limit: TODAY_SHOWN,
      },
    }),
  );

/** null: the tech follows the business default. */
export const setPercent = async (businessId: string, userId: string, techPercent: number | null) =>
  valueOrThrow(
    await getApi().call(setMemberPercent, { body: { businessId, userId, techPercent } }),
  );

/** Blank clears them (B624). */
export const saveNotes = async (businessId: string, userId: string, notes: string) =>
  valueOrThrow(await getApi().call(setMemberNotes, { body: { businessId, userId, notes } })).member;

/** The id is ours, so sending the same days again saves them once. */
export const saveDaysOff = async (businessId: string, timeOff: TimeOff) =>
  valueOrThrow(await getApi().call(addTimeOff, { params: { businessId }, body: timeOff })).timeOff;

export const removeDaysOff = async (businessId: string, timeOffId: string) =>
  valueOrThrow(await getApi().call(removeTimeOff, { params: { businessId, timeOffId } }));

export const turnOff = async (businessId: string, userId: string) =>
  valueOrThrow(await getApi().call(disableMember, { body: { businessId, userId } }));

export const turnOn = async (businessId: string, userId: string) =>
  valueOrThrow(await getApi().call(enableMember, { body: { businessId, userId } }));

/** Erases the tech's personal data in the business (B232). No Idempotency-Key: a resend answers the same erase. */
export const eraseData = async (businessId: string, userId: string) =>
  valueOrThrow(await getApi().call(eraseMember, { body: { businessId, userId } }));

/** Most open jobs the turn off confirm lists (one page). */
const OPEN_JOBS_SHOWN = 25;

/** The jobs a tech holds now in one business, for the turn off confirm. */
export const readOpenJobs = async (businessId: string, userId: string) =>
  valueOrThrow(
    await getApi().call(searchJobs, {
      body: {
        businessId,
        techIds: [userId],
        statuses: [...OPEN_JOB_STATUSES],
        limit: OPEN_JOBS_SHOWN,
      },
    }),
  );
