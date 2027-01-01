// The New job drawer's API calls through the web's typed client. Reads throw their error code
// (TanStack Query); Create job goes through `dispatchCall` and sorts the answers itself.
import {
  type CustomerAsk,
  getBoard,
  getBusinessSplit,
  getCalendar,
  HELD_READ_MS,
  LATEST_CUSTOMERS,
  listJobTypes,
  listMembers,
  listTechsFreeAt,
  lookupCustomer,
  searchCustomers,
  searchJobs,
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

/** The team's day beside the form (B908). Under "jobs", so a change of any job asks again. */
export const teamDayQuery = (businessId: string, day: string | null) =>
  queryOptions({
    queryKey: ["jobs", "newJobDay", businessId, day] as const,
    queryFn:
      day === null
        ? skipToken
        : async () =>
            valueOrThrow(
              await getApi().call(getCalendar, { query: { businessId, from: day, days: 1 } }),
            ),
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

/** The customer's next job that is not over, with its start; null: none. */
export const openJobQuery = (businessId: string, customerId: string) => ({
  queryKey: ["jobs", "newJobOpenJob", businessId, customerId] as const,
  queryFn: async () => {
    const { items } = valueOrThrow(
      await getApi().call(searchJobs, {
        body: {
          businessId,
          customerId,
          statuses: ["new", "offered", "accepted", "on_the_way", "arrived"],
          // The latest come first and the soonest is wanted.
          limit: 100,
        },
      }),
    );
    return [...items].sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
  },
});

const search = async (body: { businessId: string; q?: string; limit: number }) =>
  valueOrThrow(await getApi().call(searchCustomers, { body: { ...body, order: "last_job" } }));

/** The chips over the form (B859). */
export const latestCustomersQuery = (businessId: string) => ({
  queryKey: ["newJob", "latestCustomers", businessId] as const,
  queryFn: async () => (await search({ businessId, limit: LATEST_CUSTOMERS })).items,
});

/** Enough to say how many more fit both the digits and the name. */
const MATCHES_ASKED = 20;

/** Who fits what is typed; null: too little typed. The text goes in the body, never the URL. */
export const customerMatchesQuery = (businessId: string, asked: CustomerAsk | null) =>
  queryOptions({
    queryKey: ["newJob", "customerMatches", businessId, asked?.q] as const,
    queryFn: asked ? () => search({ businessId, q: asked.q, limit: MATCHES_ASKED }) : skipToken,
    // What was typed is a person's name or number: not kept after the form closes.
    gcTime: 0,
  });

export const dispatchCall: DispatchCall = (route, input) => getApi().call(route, input as never);
