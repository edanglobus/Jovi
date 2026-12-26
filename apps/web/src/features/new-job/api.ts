// The New job drawer's API calls through the web's typed client. Reads throw their error code
// (TanStack Query); Create job goes through `dispatchCall` and sorts the answers itself.
import {
  getBoard,
  getBusinessSplit,
  HELD_READ_MS,
  listJobTypes,
  listMembers,
  listTechsFreeAt,
  lookupCustomer,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { getApi } from "../../api";
import type { DispatchCall } from "./dispatch";

/** The business's live job types in pack order, with their custom fields. */
export const readJobTypes = async (businessId: string) =>
  valueOrThrow(await getApi().call(listJobTypes, { query: { businessId } })).jobTypes;

/** Job types rarely change, so the drawer holds them 5 minutes (B179). */
export const jobTypesQuery = (businessId: string) => ({
  queryKey: ["newJob", "jobTypes", businessId] as const,
  queryFn: () => readJobTypes(businessId),
  staleTime: HELD_READ_MS,
});

/** The business default percent for the tech share line (B187); held like the job types. */
export const splitQuery = (businessId: string) => ({
  queryKey: ["newJob", "split", businessId] as const,
  queryFn: async () =>
    valueOrThrow(await getApi().call(getBusinessSplit, { params: { businessId } })).split,
  staleTime: HELD_READ_MS,
});

/** Who is an owner, for the tech share line (B710); held like the percent. */
export const teamQuery = (businessId: string) => ({
  queryKey: ["newJob", "team", businessId] as const,
  queryFn: async () =>
    valueOrThrow(await getApi().call(listMembers, { query: { businessId } })).members,
  staleTime: HELD_READ_MS,
});

/** Who is free changes as techs work, so the open drawer asks again this often. */
const TECHS_REFRESH_MS = 60_000;

/** The board's techs and time zone. Its own key: the Today page's board is another read. */
export const techsQuery = (businessId: string) => ({
  queryKey: ["newJob", "board", businessId] as const,
  queryFn: async () => {
    const board = valueOrThrow(await getApi().call(getBoard, { query: { businessId } }));
    return { techs: board.techs, timeZone: board.timeZone };
  },
  refetchInterval: TECHS_REFRESH_MS,
});

/** Who is free at the chosen time (B499). Never kept: another look at the same time asks again. */
export const freeAtQuery = (businessId: string, asked: { start: string; minutes: number } | null) =>
  queryOptions({
    queryKey: ["newJob", "freeAt", businessId, asked?.start, asked?.minutes] as const,
    queryFn: asked
      ? async () =>
          valueOrThrow(await getApi().call(listTechsFreeAt, { query: { businessId, ...asked } }))
            .techs
      : skipToken,
    gcTime: 0,
    // The time may pass while the form is open.
    refetchInterval: () =>
      asked && Date.parse(asked.start) > Date.now() ? TECHS_REFRESH_MS : (false as const),
  });

/** The customer with this E.164 phone, or null. The phone goes in the body, never the URL. */
export const readCustomer = async (businessId: string, phone: string) =>
  valueOrThrow(await getApi().call(lookupCustomer, { body: { businessId, phone } })).customer;

export const dispatchCall: DispatchCall = (route, input) => getApi().call(route, input as never);
