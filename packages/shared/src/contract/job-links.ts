// Send a job by link to a person with no login (B653, ADR 0024): send, list, new link, stop. The raw
// link leaves the API only in the answer that made it; only its hash is saved.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b653.md)
import { z } from "zod";
import { phoneSchema } from "../phone";
import { INVITE_NAME_MAX } from "./identity";
import { defineRoute } from "./route";
import { cleanLine } from "./text-inputs";

/** Links one business can make in 24 hours. A new link for the same person and a repeat of a key don't count. */
export const JOB_LINKS_PER_DAY = 60;

// Where a person's newest link stands. Every value the page rows write is here from the start: an
// installed app fails on a value it doesn't know.
export const jobLinkStates = [
  "waiting",
  "accepted",
  "said_no",
  "ran_out",
  "stopped",
  "wrong_digits",
  "someone_else",
  "taken_back",
  "given_back",
  "canceled",
] as const;
export type JobLinkState = (typeof jobLinkStates)[number];

export const jobLinkSchema = z.object({
  id: z.uuid(),
  techId: z.uuid().describe("The person's id, as in jobs, money and listOutsideTechs"),
  name: z.string().nullable().describe("null once the person is removed"),
  phone: z
    .string()
    .nullable()
    .describe("E.164. null without team.manage, or once the person is removed"),
  state: z
    .enum(jobLinkStates)
    .describe(
      "waiting: no answer yet. accepted: they took the job, also after it is closed. The rest are over for good: said_no, ran_out (no answer in time), stopped (by the business), wrong_digits (5 wrong tries; if they have the job it stays theirs: make a new link), someone_else (took the job), taken_back, given_back, canceled (the job)",
    ),
  madeAt: z.iso.datetime(),
  endsAt: z.iso
    .datetime()
    .nullable()
    .describe("When an unanswered link stops by itself; null once accepted: no time limit"),
  endedAt: z.iso.datetime().nullable().describe("null while the link works"),
});
export type JobLink = z.infer<typeof jobLinkSchema>;

const madeJobLinkSchema = z.object({
  link: jobLinkSchema,
  url: z.string().describe("The link itself. Only in this answer: it can't be read again"),
  message: z
    .string()
    .describe(
      "The whole text to send from the owner's own phone, the url in it. Job type, city and ZIP, and time; never the customer, street, price or share",
    ),
});
export type MadeJobLink = z.infer<typeof madeJobLinkSchema>;

const jobParams = z.object({ jobId: z.uuid() });
const linkParams = jobParams.extend({ linkId: z.uuid() });

const noSuchLink = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, no such job, or no such link on it (or a newer link took its place: read the list again)",
} as const;

export const sendJobLink = defineRoute({
  id: "sendJobLink",
  method: "post",
  path: "/v1/jobs/{jobId}/links",
  tag: "dispatch",
  summary:
    "Offer a new or offered job to a person with no login: saves a new person, makes their link and the message to send. Nothing is sent by us. An older link of this person for this job stops. A repeat of the Idempotency-Key makes the unused link new. Needs job.assign too",
  access: "team.manage",
  idempotent: true,
  params: jobParams,
  body: z
    .object({
      businessId: z.uuid(),
      techId: z.uuid().optional().describe("A saved person. Leave out to send name and phone"),
      name: cleanLine(z.string().trim().min(1).max(INVITE_NAME_MAX)).optional(),
      phone: phoneSchema
        .optional()
        .describe(
          "Typed any way; saved as E.164. A phone this business saved before is that person, with the saved name",
        ),
      techPercent: z
        .int()
        .min(0)
        .max(100)
        .describe("What they keep of this job. Saved as their last share too"),
    })
    .refine(
      ({ techId, name, phone }) =>
        techId === undefined
          ? name !== undefined && phone !== undefined
          : name === undefined && phone === undefined,
      { message: "Send techId, or name and phone" },
    ),
  response: { status: 201, schema: madeJobLinkSchema },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, no such job, or it has no such outside tech (or they were removed)",
    },
    {
      status: 409,
      code: "job_not_open",
      when: "The job is already accepted, done or canceled. Nothing is saved",
    },
    {
      status: 409,
      code: "already_member",
      when: "The phone is an active member's: send it in the app. Nothing is saved",
    },
    {
      status: 409,
      code: "link_ended",
      when: "Only for a repeat of an Idempotency-Key: its link was used, replaced or ended since. Read the list",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "The business made 60 links in 24 hours. Nothing is saved. Retry-After says when to try again; a repeat of an Idempotency-Key does not count",
    },
  ],
});
export type SendJobLink = z.infer<typeof sendJobLink.body>;

export const listJobLinks = defineRoute({
  id: "listJobLinks",
  method: "get",
  path: "/v1/jobs/{jobId}/links",
  tag: "dispatch",
  summary:
    "Who got the job by link: the newest link of each person, newest first. Never the link itself or the share. No pages: a job has a handful",
  access: "job.assign",
  params: jobParams,
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ links: z.array(jobLinkSchema) }) },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business, or no such job" },
  ],
});

export const renewJobLink = defineRoute({
  id: "renewJobLink",
  method: "post",
  path: "/v1/jobs/{jobId}/links/{linkId}/renew",
  tag: "dispatch",
  summary:
    "A new link for the same person and share, e.g. for a lost phone. The old link and the browser that used it stop at once; the job keeps its status. A repeat of the Idempotency-Key makes the unused link new. Needs job.assign too: the link shows the share",
  access: "team.manage",
  idempotent: true,
  params: linkParams,
  body: z.object({ businessId: z.uuid() }),
  response: { status: 201, schema: madeJobLinkSchema },
  errors: [
    noSuchLink,
    { status: 409, code: "job_closed", when: "The job is done or canceled" },
    { status: 409, code: "link_not_theirs", when: "Someone else has the job" },
    {
      status: 409,
      code: "link_ended",
      when: "Nobody has the job and this link is over (they said no, it ran out, or it was stopped): send the job again. Or a repeat of an Idempotency-Key whose link was used, replaced or ended since",
    },
  ],
});

export const stopJobLink = defineRoute({
  id: "stopJobLink",
  method: "post",
  path: "/v1/jobs/{jobId}/links/{linkId}/stop",
  tag: "dispatch",
  summary:
    "Stop a link nobody accepted, for good. The job needs a tech again when no one else is asked. A link that is over comes back as it is",
  access: "job.assign",
  params: linkParams,
  body: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ link: jobLinkSchema }) },
  errors: [
    noSuchLink,
    {
      status: 409,
      code: "already_taken",
      when: "This person has the job, or closed it. To take an open job from them use takeBackJob",
    },
  ],
});

export const jobLinkRoutes = [sendJobLink, listJobLinks, renewJobLink, stopJobLink] as const;
