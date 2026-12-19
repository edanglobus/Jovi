// The Team page's API calls through the web's typed client. A failure throws its error code.
import {
  createInvite,
  disableMember,
  enableMember,
  getBusinessSplit,
  listInvites,
  listMembers,
  searchJobs,
  setMemberPercent,
} from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";
import { OPEN_JOB_STATUSES } from "./member";
import type { InviteBody } from "./team";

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

export const readInvites = async (businessId: string) =>
  valueOrThrow(await getApi().call(listInvites, { query: { businessId } }));

/** The business default tech percent (B254). */
export const readSplit = async (businessId: string) =>
  valueOrThrow(await getApi().call(getBusinessSplit, { params: { businessId } }));

/** The token comes back once, here; it is never asked again. */
export const sendInvite = async (businessId: string, invite: InviteBody) =>
  valueOrThrow(await getApi().call(createInvite, { body: { businessId, ...invite } }));

/** null: the tech follows the business default. */
export const setPercent = async (businessId: string, userId: string, techPercent: number | null) =>
  valueOrThrow(
    await getApi().call(setMemberPercent, { body: { businessId, userId, techPercent } }),
  );

export const turnOff = async (businessId: string, userId: string) =>
  valueOrThrow(await getApi().call(disableMember, { body: { businessId, userId } }));

export const turnOn = async (businessId: string, userId: string) =>
  valueOrThrow(await getApi().call(enableMember, { body: { businessId, userId } }));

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
