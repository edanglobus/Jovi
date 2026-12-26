// The page a job's link opens (B654), for a person with no app and no login. The token in the link and
// a cookie of the browser are the only proof. Apart from job-links.ts, the owner's JSON routes.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md)
import { z } from "zod";
import { definePage } from "./page";

/** 32 random bytes as base64url. Not the sealed "v1." token of emailed links: only its hash is saved. */
export const jobLinkTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

const jobLinkPageParams = z.object({ token: jobLinkTokenSchema });

/** The form of Accept job (application/x-www-form-urlencoded). */
export const jobLinkDigitsFormSchema = z.object({
  digits: z
    .string()
    .trim()
    .regex(/^[0-9]{4}$/),
});

export const showJobLink = definePage({
  id: "showJobLink",
  method: "get",
  path: "/j/{token}",
  tag: "dispatch",
  summary:
    "The link of a job sent to a person with no login: the offer, the job they took, or why it is over. Changes nothing (preview robots open links); sets this browser's cookie. Never the customer, street, notes or price",
  params: jobLinkPageParams,
});

export const acceptJobLink = definePage({
  id: "acceptJobLink",
  method: "post",
  path: "/j/{token}/accept",
  tag: "dispatch",
  summary:
    "Accept job, with the last 4 digits of the phone it was sent to: takes the job and ties it to this browser. On a taken job with a new link it only ties the browser. 5 wrong tries stop the link. The same press again shows the job",
  params: jobLinkPageParams,
});

export const declineJobLink = definePage({
  id: "declineJobLink",
  method: "post",
  path: "/j/{token}/decline",
  tag: "dispatch",
  summary:
    "Not this time: the business sees who said no, and other links and offers of the job still work. The same press again changes nothing",
  params: jobLinkPageParams,
});

export const dispatchPages = [showJobLink, acceptJobLink, declineJobLink] as const;
