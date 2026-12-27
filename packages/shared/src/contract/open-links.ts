// A link for anyone (B663): people ask for the job on its page, the owner reads who asked. Making,
// stopping and the list; the page's forms are in dispatch-pages.ts. Giving the job is part b.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b663.md)
import { z } from "zod";
import { passedJobRefusal } from "./passed-job-refusal";
import { defineRoute } from "./route";

/** People who can ask on one open link. Withdrawn and removed ones count too. */
export const OPEN_LINK_ASKS_MAX = 20;

export const openLinkStates = ["open", "stopped", "ran_out", "someone_else", "canceled"] as const;
export type OpenLinkState = (typeof openLinkStates)[number];

export const openLinkSchema = z.object({
  id: z.uuid(),
  state: z
    .enum(openLinkStates)
    .describe(
      "open: people can ask. The rest are over for good: stopped (by the business), ran_out (the job's start came), someone_else (somebody has the job), canceled (the job)",
    ),
  techPercent: z.int().min(0).max(100).describe("What its page says they keep"),
  madeAt: z.iso.datetime(),
  endsAt: z.iso.datetime().describe("When it stops by itself"),
  endedAt: z.iso.datetime().nullable().describe("null while it is open"),
});
export type OpenLink = z.infer<typeof openLinkSchema>;

const madeOpenLinkSchema = z.object({
  openLink: openLinkSchema,
  url: z.string().describe("The link itself. Only in this answer: it can't be read again"),
  message: z
    .string()
    .describe(
      "The whole text to share, the url in it. Job type, city and ZIP, and time; never the customer, street, price or share",
    ),
});
export type MadeOpenLink = z.infer<typeof madeOpenLinkSchema>;

export const jobAskSchema = z.object({
  id: z.uuid(),
  name: z.string().describe("As typed by a stranger. Show it as plain text"),
  phone: z.string().describe("As typed, in E.164. Nobody checked that it is theirs"),
  askedAt: z.iso.datetime(),
  who: z
    .enum(["new", "saved", "member"])
    .describe(
      "Whose number it is: nobody the business knows, an outside tech it saved, or an active member. Never a sign that the person is who they say",
    ),
  savedName: z
    .string()
    .nullable()
    .describe(
      "The outside tech's or member's own name, to show beside the typed one; null when new",
    ),
  jobs: z.int().min(0).describe("Jobs of the business a saved number has or had; 0 for the others"),
});
export type JobAsk = z.infer<typeof jobAskSchema>;

const jobParams = z.object({ jobId: z.uuid() });
const inBusiness = z.object({ businessId: z.uuid() });
const noSuchJob = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or no such job",
} as const;

export const makeOpenLink = defineRoute({
  id: "makeOpenLink",
  method: "post",
  path: "/v1/jobs/{jobId}/open-link",
  tag: "dispatch",
  summary:
    "A link for anyone, e.g. a group chat: people ask for the job on its page and nobody takes it there. The job stays as it is. Nothing is sent by us. A repeat of the Idempotency-Key makes the unused link new. Needs job.assign too",
  access: "team.manage",
  idempotent: true,
  params: jobParams,
  body: inBusiness.extend({
    techPercent: z.int().min(0).max(100).describe("What whoever gets the job keeps"),
  }),
  response: { status: 201, schema: madeOpenLinkSchema },
  errors: [
    noSuchJob,
    passedJobRefusal,
    {
      status: 409,
      code: "job_not_open",
      when: "Somebody has the job, or it is done or canceled. Nothing is saved",
    },
    {
      status: 409,
      code: "open_link_exists",
      when: "The job has an open link that works. Stop it first",
    },
    {
      status: 409,
      code: "link_ended",
      when: "Only for a repeat of an Idempotency-Key: its link is over, or somebody asked on it. Read the list",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "The business made 60 links in 24 hours, personal and open together. Nothing is saved. Retry-After says when to try again",
    },
  ],
});
export type MakeOpenLink = z.infer<typeof makeOpenLink.body>;

export const stopOpenLink = defineRoute({
  id: "stopOpenLink",
  method: "post",
  path: "/v1/jobs/{jobId}/open-link/stop",
  tag: "dispatch",
  summary:
    "Stop the job's open link for good: nobody new can ask, and who asked stays in the list. One that is over comes back as it is",
  access: "job.assign",
  params: jobParams,
  body: inBusiness,
  // No share here: who only assigns jobs may not read it.
  response: {
    status: 200,
    schema: z.object({ openLink: openLinkSchema.omit({ techPercent: true }) }),
  },
  errors: [{ ...noSuchJob, when: `${noSuchJob.when}, or it never had an open link` }],
});

export const listJobAsks = defineRoute({
  id: "listJobAsks",
  method: "get",
  path: "/v1/jobs/{jobId}/asks",
  tag: "dispatch",
  summary:
    "The job's newest open link, and who wants the job: one row per number, newest first, without who withdrew or was removed. No pages: at most 100. Names and numbers go 7 days after their link ended. Needs job.assign too",
  access: "team.manage",
  params: jobParams,
  query: inBusiness,
  response: {
    status: 200,
    schema: z.object({
      openLink: openLinkSchema.nullable().describe("null: the job never had one"),
      asks: z.array(jobAskSchema),
    }),
  },
  errors: [noSuchJob],
});

export const removeJobAsk = defineRoute({
  id: "removeJobAsk",
  method: "delete",
  path: "/v1/jobs/{jobId}/asks/{askId}",
  tag: "dispatch",
  summary:
    "Take a number off the job's list for good. Their page doesn't tell. Already removed: also 204. Needs job.assign too",
  access: "team.manage",
  params: jobParams.extend({ askId: z.uuid() }),
  query: inBusiness,
  response: { status: 204 },
  errors: [{ ...noSuchJob, when: `${noSuchJob.when}, or no such ask on it` }],
});

export const openLinkRoutes = [makeOpenLink, stopOpenLink, listJobAsks, removeJobAsk] as const;
