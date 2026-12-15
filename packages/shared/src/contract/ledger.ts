// Ledger routes and shapes: balances and a tech's lines (F5).
// Spec: agent-os/specs/2026-12-14-0600-ledger-balance, 2026-12-15-0630-owner-balances (B89 techName)
import { z } from "zod";
import { MAX_CLOSE_CENTS } from "../constants/limits";
import { moneyParties, partLineSchema, paymentMethods } from "./jobs";
import { defineRoute, pageOf, pageQuerySchema } from "./route";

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
});
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;

// Spec: agent-os/specs/2026-12-15-0142-ledger-line-labels
/** A ledger entry as the tech's lines list it: with the words its row shows (B142). */
export const listedLedgerEntrySchema = ledgerEntrySchema.extend({
  jobTypeName: z
    .string()
    .nullable()
    .describe("The job's type name, e.g. Repair; null when the entry has no job"),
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
  response: { status: 200, schema: z.object({ balances: z.array(balanceSchema) }) },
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
    "Close week for one tech: settles every entry not settled yet, so the balance starts again at 0 and those jobs are locked",
  access: "settlement.manage",
  idempotent: true,
  body: z.object({ businessId: z.uuid(), techId: z.uuid() }),
  response: { status: 201, schema: z.object({ settlement: settlementSchema }) },
  errors: [
    notFound,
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
  amountCents: z.int(),
  partsCents: z.int().describe("Every part line"),
  techPartsCents: z.int().describe("Part lines the tech paid: they come back to the tech first"),
  paidTo: z.enum(moneyParties),
  techPercent: z.int(),
  techCutCents: z
    .int()
    .describe("The tech's percent of the amount after parts: below zero when parts cost more"),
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
    amountCents: previewCents.describe("What the customer paid, in cents"),
    parts: z.array(partLineSchema).max(50).default([]),
    paymentMethod: z.enum(paymentMethods),
    paidTo: z
      .enum(moneyParties)
      .optional()
      .describe("Who received the money; default: the business for card, else the tech"),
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
      when: "The job is not arrived, so it can't close as done",
    },
  ],
});

export const ledgerRoutes = [
  listBalances,
  listLedgerEntries,
  closeSettlement,
  listSettlements,
  getSettlement,
  previewJobClose,
] as const;
