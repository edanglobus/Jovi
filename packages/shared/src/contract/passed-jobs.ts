// A job passed to another business (B661, ADR 0026): someone puts a job they accepted by link in their own
// business. The code comes from the link page, works once and for 30 minutes.
// Spec: agent-os/specs/2026-12-26-1000-pass-to-business (b661.md)
import { z } from "zod";
import { jobNumberSchema } from "./jobs";
import { defineRoute } from "./route";

/** How long the code of "Send one of your techs" works. */
export const PASS_CODE_MINUTES = 30;

/** 32 random bytes as base64url. Only its hash is saved: never log it, never put it in a query. */
export const passCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

const codeEnded = {
  status: 409,
  code: "code_ended",
  when: "The code is unknown, used, replaced or older than 30 minutes, or the job left this person. One answer for all. The job is still on the link page unless it left them",
} as const;

const jobStarted = {
  status: 409,
  code: "job_started",
  when: "I'm on my way was pressed on the link page: the job stays there. Nothing is saved",
} as const;

export const passedJobPreviewSchema = z.object({
  from: z.object({ name: z.string() }).describe("The business that sent the job"),
  jobType: z.string(),
  city: z.string().nullable().describe("null when the address was typed by hand"),
  startsAt: z.iso.datetime().nullable().describe("null: now"),
  timeZone: z.string().describe("IANA name, of the business that sent the job"),
  sharePercent: z.int().min(0).max(100).describe("What the business that takes the job keeps"),
  businesses: z
    .array(z.object({ id: z.uuid(), name: z.string() }))
    .describe(
      "Where the caller can put it: they hold job.assign and team.manage there. Never the business that sent it. Empty: make a business first, the code still works",
    ),
});
export type PassedJobPreview = z.infer<typeof passedJobPreviewSchema>;

export const lookAtPassedJob = defineRoute({
  id: "lookAtPassedJob",
  method: "post",
  path: "/v1/passed-jobs/look",
  tag: "dispatch",
  summary:
    "What the code of a job accepted by link opens: the job in short, never the customer, street, notes or price, and the caller's businesses it can go to. Changes nothing and does not use the code up. POST keeps the code out of URLs and logs",
  access: "signed_in",
  noBusinessCheck:
    "The code is the proof, and the caller may have no business yet; the database lists only their own, read live",
  body: z.object({ code: passCodeSchema }),
  response: { status: 200, schema: passedJobPreviewSchema },
  errors: [codeEnded, jobStarted],
});

export const takePassedJob = defineRoute({
  id: "takePassedJob",
  method: "post",
  path: "/v1/passed-jobs/take",
  tag: "dispatch",
  summary:
    "Put the job in the caller's business: makes that business's own copy, with no tech yet, and links the two businesses. The business that sent it still has its job, accepted. Uses the code up. Needs job.assign too",
  access: "team.manage",
  idempotent: true,
  body: z.object({ code: passCodeSchema, businessId: z.uuid() }),
  response: {
    status: 201,
    schema: z.object({
      job: z
        .object({ id: z.uuid(), number: jobNumberSchema, businessId: z.uuid() })
        .describe("The copy, with this business's own number. Open it with getJob"),
    }),
  },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business, or it is closed" },
    codeEnded,
    jobStarted,
    {
      status: 409,
      code: "own_business",
      when: "This business sent the job. The code still works for another one",
    },
    {
      status: 409,
      code: "linked_elsewhere",
      when: "Jobs sent to this person already go to another business. The code still works for that one",
    },
    {
      status: 409,
      code: "already_linked",
      when: "This business already gets jobs from the sender under another phone number. The job stays on the link page",
    },
  ],
});
export type TakePassedJob = z.infer<typeof takePassedJob.body>;

/** Not in apiRoutes until the API serves them. */
export const passedJobRoutes = [lookAtPassedJob, takePassedJob] as const;
