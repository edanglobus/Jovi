// The Team page's API calls through the web's typed client. A failure throws its error code.
import { createInvite, listInvites, listMembers } from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";
import type { InviteBody } from "./team";

/** Every query of a business's team sits under this key, so an invite reads all again. */
export const teamKey = (businessId: string | null) => ["team", businessId] as const;

export const readMembers = async (businessId: string) =>
  valueOrThrow(await getApi().call(listMembers, { query: { businessId } }));

export const readInvites = async (businessId: string) =>
  valueOrThrow(await getApi().call(listInvites, { query: { businessId } }));

/** The token comes back once, here; it is never asked again. */
export const sendInvite = async (businessId: string, invite: InviteBody) =>
  valueOrThrow(await getApi().call(createInvite, { body: { businessId, ...invite } }));
