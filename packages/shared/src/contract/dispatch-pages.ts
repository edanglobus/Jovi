// The page a job's link opens (B654 to B656, a link for anyone: B663), for a person with no app and no login. The token in the link and
// a cookie of the browser are the only proof. Apart from job-links.ts, the owner's JSON routes.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md, b656.md, b663.md)
import { z } from "zod";
import { MAX_CLOSE_CENTS } from "../constants/limits";
import { centsOfText } from "../money";
import { phoneSchema } from "../phone";
import { taxRateOfText } from "../tax";
import { moneyParties, movableStatuses, paymentMethods } from "./jobs";
import { definePage } from "./page";
import { cleanLine } from "./text-inputs";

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

/** The one button of the job: I'm on my way, then I've arrived. */
export const jobLinkStatusFormSchema = z.object({ status: z.enum(movableStatuses) });

/** Why they can't do it. Keys: the page shows the words and the job saves them. */
export const giveBackReasons = ["late", "not_my_work", "no_part", "other"] as const;
export type GiveBackReason = (typeof giveBackReasons)[number];

export const jobLinkGiveBackFormSchema = z.object({ reason: z.enum(giveBackReasons) });

/** Dollars as a person types them, in cents; blank is null. */
const typedCents = z
  .string()
  .max(20)
  .transform((text): number | null | undefined => centsOfText(text))
  .pipe(z.int().min(0).max(MAX_CLOSE_CENTS).nullable());

/** The form of Close the job, as typed. A field that is not in the form is read as blank. */
export const jobLinkCloseFormSchema = z.object({
  /** Before tax. $0.00 is an amount, blank is not. */
  amount: typedCents.pipe(z.int()),
  method: z.enum(paymentMethods),
  paid_to: z.enum(moneyParties),
  /** Only what the tech paid for. */
  parts: typedCents.transform((cents) => cents ?? 0),
  tax: z.string().max(10).transform(taxRateOfText).pipe(z.int().nullable()),
  /** The rate the form began with, in basis points; blank or not a number is none. */
  start_tax: z.coerce.number<string>().int().min(1).max(10_000).nullable().catch(null),
});

const hiddenNumber = z
  .string()
  .regex(/^-?[0-9]{1,9}$/)
  .transform(Number);

/** What the check page showed, sent back with Close job. Other numbers now: it asks again. */
export const jobLinkSeenFormSchema = z.object({
  seen_percent: hiddenNumber,
  seen_total: hiddenNumber,
  seen_keep: hiddenNumber,
  seen_move: hiddenNumber,
});

/** "J. St. John" is a name. "www.x", "a/b" and "key.com" would become a link in the owner's messages. */
const webAddress =
  /\/|www\.|[\p{L}\p{N}]{2,}\.\p{L}{2,}|\.(?:app|co|com|io|ly|me|net|org)(?![\p{L}\p{N}])/iu;

/** The form of I want this job. Anyone can send it, so the name is a stranger's text. */
export const jobLinkAskFormSchema = z.object({
  name: cleanLine(z.string().trim().min(1).max(60)).refine((name) => !webAddress.test(name)),
  phone: phoneSchema,
});

export const showJobLink = definePage({
  id: "showJobLink",
  method: "get",
  path: "/j/{token}",
  tag: "dispatch",
  summary:
    "The link of a job sent to a person with no login: the offer, the job they took, or why it is over. Changes nothing (preview robots open links); sets this browser's cookie. The customer, address, notes and price only in the browser that took the job, until it is closed; then 30 days its money",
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

export const moveJobLink = definePage({
  id: "moveJobLink",
  method: "post",
  path: "/j/{token}/status",
  tag: "dispatch",
  summary:
    "I'm on my way, or I've arrived, from the browser that took the job. The same press again, or one the job is past, changes nothing and shows the job",
  params: jobLinkPageParams,
});

export const showGiveBack = definePage({
  id: "showGiveBack",
  method: "get",
  path: "/j/{token}/give-back",
  tag: "dispatch",
  summary: "The reasons to give the job back, in the browser that took it. Changes nothing",
  params: jobLinkPageParams,
});

export const giveBackJobLink = definePage({
  id: "giveBackJobLink",
  method: "post",
  path: "/j/{token}/give-back",
  tag: "dispatch",
  summary:
    "Gives the job back with a reason, before arriving: it needs a tech again, the office is notified and the link is over. The same press again changes nothing",
  params: jobLinkPageParams,
});

export const showCloseJobLink = definePage({
  id: "showCloseJobLink",
  method: "get",
  path: "/j/{token}/close",
  tag: "dispatch",
  summary:
    "The close form of an arrived job, in the browser that took it: what the customer paid, who has the money, own parts. Changes nothing",
  params: jobLinkPageParams,
});

export const reopenCheckJobLink = definePage({
  id: "reopenCheckJobLink",
  method: "get",
  path: "/j/{token}/close/check",
  tag: "dispatch",
  summary: "A tab with the check that the browser opens again: goes to the form. Changes nothing",
  params: jobLinkPageParams,
});

export const checkCloseJobLink = definePage({
  id: "checkCloseJobLink",
  method: "post",
  path: "/j/{token}/close/check",
  tag: "dispatch",
  summary:
    "What the tech keeps and gives with these amounts, or the form again to change them. Saves nothing",
  params: jobLinkPageParams,
});

export const closeJobLink = definePage({
  id: "closeJobLink",
  method: "post",
  path: "/j/{token}/close",
  tag: "dispatch",
  summary:
    "Closes the job as done with the amounts and writes the tech's ledger move. Asks again, saving nothing, when the numbers are not the ones the tech saw, or the parts cost more than the job and nobody confirmed it. The same press again shows the closed job",
  params: jobLinkPageParams,
});

// The two of an open link (B663) are not in the list below yet: they come with their red tests.
export const askJobLink = definePage({
  id: "askJobLink",
  method: "post",
  path: "/j/{token}/ask",
  tag: "dispatch",
  summary:
    "I want this job, on a link for anyone: a name and a phone for the business to pick from. Never takes the job. The answer is the same whoever's number it is. One ask per browser; the same press again changes nothing",
  params: jobLinkPageParams,
});

export const withdrawJobLink = definePage({
  id: "withdrawJobLink",
  method: "post",
  path: "/j/{token}/withdraw",
  tag: "dispatch",
  summary:
    "I don't want it any more, from the browser that asked: the business no longer sees this ask. The same press again changes nothing",
  params: jobLinkPageParams,
});

export const dispatchPages = [
  showJobLink,
  acceptJobLink,
  declineJobLink,
  moveJobLink,
  showGiveBack,
  giveBackJobLink,
  showCloseJobLink,
  reopenCheckJobLink,
  checkCloseJobLink,
  closeJobLink,
] as const;
