// Ledger routes and shapes: balances and a tech's lines (F5).
// Spec: agent-os/specs/2026-12-14-0600-ledger-balance, 2026-12-15-0630-owner-balances (B89 techName)
import { z } from "zod";
import { MAX_CLOSE_CENTS } from "../constants/limits";
import { taxBasisPoints } from "./estimates";
import {
  jobTechChanged,
  listedTax,
  moneyParties,
  notPaidSchema,
  partLineInput,
  paymentMethods,
  seenTechId,
  taxOnAmount,
} from "./jobs";
import { defineRoute, pageOf, pageQuerySchema } from "./route";
import { linesInput } from "./text-inputs";

/** job: the move written on close. correction: the owner changed a closed job's amount. */
export const ledgerEntryKinds = ["job", "correction"] as const;

export const ledgerEntrySchema = z.object({
  id: z.uuid(),
  techId: z.uuid(),
  jobId: z.uuid().nullable(),
  kind: z.enum(ledgerEntryKinds),
  cents: z.int().describe("From the tech's side: positive, the business owes the tech"),
  createdBy: z.uuid().nullable().describe("null when no person wrote it"),
  createdAt: z.iso.datetime(),
  reason: z.string().nullable().describe("Why the owner corrected the amount; null on a job line"),
});
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;

// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes (3)
/** The money behind a job line: what the customer paid, to whom, and what the tech keeps of it. */
export const linePaySchema = z.object({
  paidTo: z.enum(moneyParties),
  paymentMethod: z.enum(paymentMethods).nullable(),
  paidCents: z.int().describe("With the tax"),
  techShareCents: z.int(),
});
export type LinePay = z.infer<typeof linePaySchema>;

// Spec: agent-os/specs/2026-12-15-0142-ledger-line-labels
/** A ledger entry as the tech's lines list it: with the words its row shows (B142). */
export const listedLedgerEntrySchema = ledgerEntrySchema.extend({
  jobTypeName: z
    .string()
    .nullable()
    .describe("The job's type name, e.g. Repair; null when the entry has no job"),
  jobNumber: z.int().nullable().describe("Shown as #1042; null when the entry has no job"),
  pay: linePaySchema
    .nullable()
    .describe("Why the line is this much; null on a correction and on a job corrected since"),
});
export type ListedLedgerEntry = z.infer<typeof listedLedgerEntrySchema>;

export const balanceSchema = z.object({
  techId: z.uuid(),
  techName: z
    .string()
    .nullable()
    .describe("The tech's name as the business sees it; null when the person was deleted"),
  balanceCents: z.int().describe("Positive: the business owes the tech. Never stored"),
});
export type Balance = z.infer<typeof balanceSchema>;

// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4
/** A balance as listBalances lists it: with the jobs behind it, as Today's balance row (B381). */
export const listedBalanceSchema = balanceSchema.extend({
  jobs: z.int().min(0).describe("Different jobs behind the entries not settled yet"),
  settledAt: z.iso.datetime().nullable().describe("The tech's last settle-up; null when none yet"),
});
export type ListedBalance = z.infer<typeof listedBalanceSchema>;

const notFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business",
} as const;

export const listBalances = defineRoute({
  id: "listBalances",
  method: "get",
  path: "/v1/balances",
  tag: "ledger",
  summary:
    "Balances in one business: every tech with entries if you see every balance, else only your own",
  access: "balance.view_own",
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ balances: z.array(listedBalanceSchema) }) },
  errors: [notFound],
});

export const listLedgerEntries = defineRoute({
  id: "listLedgerEntries",
  method: "get",
  path: "/v1/ledger-entries",
  tag: "ledger",
  summary:
    "A tech's ledger entries in one business, newest first: your own, or any tech's if you see every balance",
  access: "balance.view_own",
  query: pageQuerySchema.extend({ businessId: z.uuid(), techId: z.uuid() }),
  response: { status: 200, schema: pageOf(listedLedgerEntrySchema) },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or the cursor is broken" },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or asks for another tech's lines without seeing every balance",
    },
  ],
});

// Spec: agent-os/specs/2026-12-14-0700-settlement
export const settlementSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  techId: z.uuid(),
  amountCents: z
    .int()
    .describe(
      "Sum of the entries it settled, from the tech's side: positive, the business paid the tech",
    ),
  entryCount: z.int(),
  closedAt: z.iso.datetime(),
  closedBy: z.uuid().nullable(),
});
export type Settlement = z.infer<typeof settlementSchema>;

export const closeSettlement = defineRoute({
  id: "closeSettlement",
  method: "post",
  path: "/v1/settlements",
  tag: "ledger",
  summary:
    "Close week for one tech: settles every entry not settled yet, so the balance starts again at 0",
  access: "settlement.manage",
  idempotent: true,
  body: z.object({
    businessId: z.uuid(),
    techId: z.uuid(),
    // Spec: agent-os/specs/2026-12-23-0001-settle-up-seen-amount (B441)
    seenBalanceCents: z
      .int()
      .optional()
      .describe(
        "The balance the person saw and confirmed, signed as in listBalances. Always send it; without it (older apps) the live balance is settled unchecked",
      ),
  }),
  response: { status: 201, schema: z.object({ settlement: settlementSchema }) },
  errors: [
    notFound,
    {
      status: 409,
      code: "balance_changed",
      when: "The live balance is not seenBalanceCents. Nothing was settled: read it again",
    },
    { status: 409, code: "nothing_to_settle", when: "The tech has no entries left to settle" },
  ],
});

export const listSettlements = defineRoute({
  id: "listSettlements",
  method: "get",
  path: "/v1/settlements",
  tag: "ledger",
  summary:
    "A tech's settlements in one business, newest first: your own, or any tech's if you see every balance",
  access: "balance.view_own",
  query: pageQuerySchema.extend({ businessId: z.uuid(), techId: z.uuid() }),
  response: { status: 200, schema: pageOf(settlementSchema) },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or the cursor is broken" },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or asks for another tech's settlements without seeing every balance",
    },
  ],
});

export const getSettlement = defineRoute({
  id: "getSettlement",
  method: "get",
  path: "/v1/settlements/{settlementId}",
  tag: "ledger",
  summary: "One settlement with the entries it settled, newest first. Read-only",
  access: "balance.view_own",
  params: z.object({ settlementId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ settlement: settlementSchema, entries: z.array(ledgerEntrySchema) }),
  },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "No such settlement in the business, or another tech's without seeing every balance",
    },
  ],
});

// Spec: agent-os/specs/2026-12-14-2105-close-split-preview (B90). Reads only, writes nothing.
export const closePreviewSchema = z.object({
  amountCents: z.int().describe("Before tax"),
  ...taxOnAmount,
  partsCents: z.int().describe("Every part line"),
  techPartsCents: z.int().describe("Part lines the tech paid: they come back to the tech first"),
  paidTo: z.enum(moneyParties),
  techPercent: z.int(),
  techCutCents: z
    .int()
    .describe(
      "The tech's percent of the amount after parts, and of the tax when the business splits it: below zero when parts cost more",
    ),
  techShareCents: z.int().describe("What the tech keeps: their parts back plus their cut"),
  businessShareCents: z.int(),
  balanceChangeCents: z
    .int()
    .describe("The ledger move the close would write: positive, the business owes the tech"),
});
export type ClosePreview = z.infer<typeof closePreviewSchema>;

const previewCents = z.int().min(0).max(MAX_CLOSE_CENTS);

export const previewJobClose = defineRoute({
  id: "previewJobClose",
  method: "post",
  path: "/v1/jobs/{jobId}/close-preview",
  tag: "ledger",
  summary:
    "The split a done close would make for this amount and these parts, with the job's percent. Writes nothing",
  access: "job.close",
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    amountCents: previewCents.describe("The price before tax, in cents"),
    taxBasisPoints: taxBasisPoints
      .nullable()
      .optional()
      .describe("Tax on top; left out, null or 0 is no tax"),
    parts: z.array(partLineInput).max(50).default([]),
    paymentMethod: z.enum(paymentMethods),
    paidTo: z
      .enum(moneyParties)
      .optional()
      .describe("Who received the money; default: the business for card, else the tech"),
    techId: seenTechId,
  }),
  response: { status: 200, schema: z.object({ preview: closePreviewSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job they can close",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job can't close as done now: it needs arrived, or with job.view_all accepted, on the way or arrived",
    },
    { ...jobTechChanged, when: "techId is not the job's tech now: read the job again" },
  ],
});

// Spec: agent-os/specs/2026-12-15-1025-ask-amount-fix (B69). 8.6: a tech can't edit a closed
// job's amount, they ask for a fix; the owner corrects it (correctJobAmount).
/** The chips on "Question a line" (design: earnings-settle-up-dispute-a-line). */
export const fixReasons = ["wrong_price", "parts_missing", "not_my_job"] as const;
export type FixReason = (typeof fixReasons)[number];

/** Longest "What's wrong" note. */
export const MAX_FIX_NOTE_CHARS = 500;

export const fixRequestSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  jobId: z.uuid(),
  jobNumber: z.int().describe("Shown as #1042"),
  jobTypeName: z.string(),
  techId: z.uuid(),
  techName: z.string().nullable().describe("null when the person was deleted"),
  reason: z.enum(fixReasons),
  note: z.string().nullable(),
  createdAt: z.iso.datetime(),
  answeredAt: z.iso
    .datetime()
    .nullable()
    .describe("When the owner corrected the job after the ask; null: still open"),
});
export type FixRequest = z.infer<typeof fixRequestSchema>;

/** One done job's money line as its tech sees it: what "Question a line" shows. */
export const jobLineSchema = z.object({
  jobId: z.uuid(),
  businessName: z.string().describe("For the header: a tech can't read the business details"),
  jobNumber: z.int(),
  jobTypeName: z.string(),
  amountCents: z.int().describe("The price before tax, as last closed or corrected"),
  techPercent: z.int(),
  lineCents: z.int().describe("Sum of the tech's ledger moves for this job, from the tech's side"),
  ownerName: z.string().nullable().describe("Who gets the ask; null when no owner has a name"),
  openFixRequest: fixRequestSchema.nullable().describe("Your ask not answered yet, if any"),
});
export type JobLine = z.infer<typeof jobLineSchema>;

const ownJobNotFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or no such job of theirs",
} as const;

export const getJobLine = defineRoute({
  id: "getJobLine",
  method: "get",
  path: "/v1/jobs/{jobId}/line",
  tag: "ledger",
  summary: "Your money line for one done job of yours, with the owner's name and your open ask",
  access: "balance.view_own",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ line: jobLineSchema }) },
  errors: [
    ownJobNotFound,
    { status: 409, code: "illegal_status_change", when: "The job is not done, so it has no line" },
  ],
});

export const createFixRequest = defineRoute({
  id: "createFixRequest",
  method: "post",
  path: "/v1/jobs/{jobId}/fix-requests",
  tag: "ledger",
  summary:
    "Ask the owner to fix the amount of a done job of yours. Changes no money; the owner corrects it",
  access: "balance.view_own",
  idempotent: true,
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    reason: z.enum(fixReasons),
    note: linesInput(MAX_FIX_NOTE_CHARS)
      .nullable()
      .default(null)
      .describe("What's wrong; empty counts as none"),
  }),
  response: { status: 201, schema: z.object({ fixRequest: fixRequestSchema }) },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong" },
    ownJobNotFound,
    { status: 409, code: "illegal_status_change", when: "The job is not done" },
    { status: 409, code: "fix_already_asked", when: "You already have an open ask on this job" },
  ],
});

/** open: not answered yet. all: answered ones too. */
export const fixRequestStates = ["open", "all"] as const;

export const listFixRequests = defineRoute({
  id: "listFixRequests",
  method: "get",
  path: "/v1/fix-requests",
  tag: "ledger",
  summary:
    "Asks for a fix in one business, newest first: every tech's if you see every balance, else your own",
  access: "balance.view_own",
  query: pageQuerySchema.extend({
    businessId: z.uuid(),
    state: z.enum(fixRequestStates).default("open"),
  }),
  response: { status: 200, schema: pageOf(fixRequestSchema) },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or the cursor is broken" },
    notFound,
  ],
});

// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B669). Reads only, writes nothing.
/** At most this many jobs come with one group; `jobCount` says how many there are. */
export const MAX_SETTLE_GROUP_JOBS = 50;

export const settleSides = ["business", "tech", "customer"] as const;

export const jobToSettleSchema = z.object({
  jobId: z.uuid(),
  jobNumber: z.int().describe("Shown as #1042"),
  jobTypeName: z.string(),
  customerName: z
    .string()
    .nullable()
    .describe("null when the customer was erased, or without customer.view"),
  address: z.string().nullable().describe("null when customerName is hidden or erased"),
  closedAt: z.iso.datetime().describe("The job's day"),
  techId: z.uuid().nullable().describe("Who did the job, in both kinds of group"),
  techName: z.string().nullable().describe("null when removed"),
  techPercent: z
    .int()
    .nullable()
    .describe("What the tech keeps; null on an owner's job with no split, or without job.view_all"),
  taxCents: listedTax.describe(
    "The job's whole tax as it is now, also when only a part of the job is open; null without job.view_all",
  ),
  settledAt: z.iso
    .datetime()
    .nullable()
    .describe(
      "In the customers group, when the job was settled up with its tech; null while that is open, and on a job with no split",
    ),
  bothOpen: z
    .boolean()
    .describe("Open with the tech and with the customer: in both groups. false without job.close"),
  cents: z
    .int()
    .describe(
      "In a tech group, the sum of the job's open entries (positive: the business owes the tech). In the customers group, the invoice total, else what the not paid job owes: 0 while it has no price",
    ),
  owes: z.enum(settleSides).nullable().describe("Who owes this amount; null when it is 0"),
  invoice: z
    .object({
      id: z.uuid(),
      number: z.int(),
      days: z.int().min(0).describe("Business days since it was sent; 0 today"),
      taxCents: listedTax.describe(
        "The invoice's own tax; its rate can differ from the job's. 0 without a rate, null without job.view_all",
      ),
    })
    .nullable()
    .describe(
      "The unpaid invoice, in the customers group only; null on a job closed as not paid with none",
    ),
  notPaid: notPaidSchema
    .nullable()
    .optional()
    .describe(
      "In the customers group, a job closed as not paid: markJobPaid pays it, and its invoice. Left out by an API from before it",
    ),
});
export type JobToSettle = z.infer<typeof jobToSettleSchema>;

export const settleGroupSchema = z.object({
  kind: z.string().describe("customers or tech. An app skips a kind it doesn't know"),
  techId: z.uuid().nullable().describe("null unless the group is a tech"),
  techName: z.string().nullable(),
  totalCents: z
    .int()
    .describe(
      "A tech: the balance, as listBalances (positive: the business owes the tech). Customers: what they owe",
    ),
  jobCount: z.int().min(0).describe("Every job of the group, also past the ones listed"),
  settledAt: z.iso.datetime().nullable().describe("The tech's last settle-up; null when none yet"),
  jobs: z
    .array(jobToSettleSchema)
    .max(MAX_SETTLE_GROUP_JOBS)
    .describe("Customers: the one that waits longest first. A tech: newest job first"),
});
export type SettleGroup = z.infer<typeof settleGroupSchema>;

export const jobsToSettleSchema = z.object({
  counts: z.object({
    all: z.int().min(0).describe("Different jobs: one open with both sides counts once"),
    techs: z.int().min(0),
    customers: z.int().min(0),
  }),
  totals: z.object({
    techsOweCents: z.int().min(0),
    youOweCents: z.int().min(0),
    customersOweCents: z
      .int()
      .min(0)
      .nullable()
      .describe("null without job.close: the customers group is left out"),
  }),
  groups: z
    .array(settleGroupSchema)
    .describe("Customers first, then techs by the size of the balance. Empty: all settled"),
});
export type JobsToSettle = z.infer<typeof jobsToSettleSchema>;

export const getJobsToSettle = defineRoute({
  id: "getJobsToSettle",
  method: "get",
  path: "/v1/jobs-to-settle",
  tag: "ledger",
  summary:
    "Every job with open money in one business, grouped by who owes: customers, then each tech. The customers group needs job.close",
  access: "balance.view_all",
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: jobsToSettleSchema },
  errors: [{ status: 400, code: "validation_failed", when: "A field is wrong" }, notFound],
});

export const ledgerRoutes = [
  getJobsToSettle,
  listBalances,
  listLedgerEntries,
  closeSettlement,
  listSettlements,
  getSettlement,
  previewJobClose,
  getJobLine,
  createFixRequest,
  listFixRequests,
] as const;
