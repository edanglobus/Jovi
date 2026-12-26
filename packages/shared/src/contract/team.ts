// What an owner keeps about a person on the team: private notes and days off (B624).
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
import { z } from "zod";
import { defineRoute } from "./route";
import { linesInput } from "./text-inputs";

export const MAX_MEMBER_NOTES = 2_000;
/** Longest days off in one go, in days. */
export const MAX_TIME_OFF_DAYS = 366;

const personNotFound = {
  status: 404,
  code: "not_found",
  when: "The caller or the person is not in the business",
} as const;

// Postgres has no year 0: it would answer a 500.
const daySchema = z.iso.date().refine((day) => !day.startsWith("0000"), "No year 0");

export const setMemberNotes = defineRoute({
  id: "setMemberNotes",
  method: "post",
  path: "/v1/members/notes",
  tag: "identity",
  summary:
    "Save the team's private notes about a person; blank clears them. A tech never reads them; who manages the team does",
  access: "team.manage",
  body: z.object({
    businessId: z.uuid(),
    userId: z.uuid(),
    notes: linesInput(MAX_MEMBER_NOTES),
  }),
  response: {
    status: 200,
    schema: z.object({
      member: z.object({ userId: z.uuid(), notes: z.string().nullable() }),
    }),
  },
  errors: [personNotFound],
});

// Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B802)
export const setMemberLocation = defineRoute({
  id: "setMemberLocation",
  method: "post",
  path: "/v1/members/location",
  tag: "identity",
  summary:
    "Turn location on or off for a person. Off for everyone at first. On: their phone may ask to share where they tap On my way and Arrived, and they can say no",
  access: "team.manage",
  body: z.object({ businessId: z.uuid(), userId: z.uuid(), locationOn: z.boolean() }),
  response: {
    status: 200,
    schema: z.object({ member: z.object({ userId: z.uuid(), locationOn: z.boolean() }) }),
  },
  errors: [personNotFound],
});

/** Days a person does not work, both ends included, as calendar days of the business. */
export const timeOffSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  firstDay: z.iso.date(),
  lastDay: z.iso.date(),
});

export type TimeOff = z.infer<typeof timeOffSchema>;

export const listTimeOff = defineRoute({
  id: "listTimeOff",
  method: "get",
  path: "/v1/businesses/{businessId}/time-off",
  tag: "identity",
  summary:
    "The team's days off that end on `from` or later, by first day, unpaged. Only shown: a job can still be given to a person who is off",
  access: "job.view_all",
  params: z.object({ businessId: z.uuid() }),
  query: z.object({ from: daySchema.describe("A calendar day of the business") }),
  response: { status: 200, schema: z.object({ timeOff: z.array(timeOffSchema) }) },
  errors: [],
});

export const addTimeOff = defineRoute({
  id: "addTimeOff",
  method: "post",
  path: "/v1/businesses/{businessId}/time-off",
  tag: "identity",
  summary:
    "Add days off for a person. `id` is made by the client: sending the same request again answers the saved one",
  access: "team.manage",
  params: z.object({ businessId: z.uuid() }),
  body: timeOffSchema
    .extend({ firstDay: daySchema, lastDay: daySchema })
    .refine(({ firstDay, lastDay }) => lastDay >= firstDay, {
      path: ["lastDay"],
      message: "Not before the first day",
    })
    .refine(
      ({ firstDay, lastDay }) =>
        Date.parse(lastDay) - Date.parse(firstDay) < MAX_TIME_OFF_DAYS * 86_400_000,
      { path: ["lastDay"], message: "At most a year" },
    ),
  response: { status: 200, schema: z.object({ timeOff: timeOffSchema }) },
  errors: [
    personNotFound,
    {
      status: 409,
      code: "time_off_overlaps",
      when: "The person is already off on one of these days",
    },
    { status: 409, code: "time_off_id_taken", when: "Other days off have this id" },
  ],
});

export const removeTimeOff = defineRoute({
  id: "removeTimeOff",
  method: "delete",
  path: "/v1/businesses/{businessId}/time-off/{timeOffId}",
  tag: "identity",
  summary: "Remove days off. Already removed: also 204",
  access: "team.manage",
  params: z.object({ businessId: z.uuid(), timeOffId: z.uuid() }),
  response: { status: 204 },
  errors: [],
});

export const teamRoutes = [
  setMemberNotes,
  setMemberLocation,
  listTimeOff,
  addTimeOff,
  removeTimeOff,
] as const;
