// Ledger routes and shapes: balances and a tech's lines (F5).
// Spec: agent-os/specs/2026-12-14-0600-ledger-balance
import { z } from "zod";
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

export const balanceSchema = z.object({
  techId: z.uuid(),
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
  response: { status: 200, schema: pageOf(ledgerEntrySchema) },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or the cursor is broken" },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or asks for another tech's lines without seeing every balance",
    },
  ],
});

export const ledgerRoutes = [listBalances, listLedgerEntries] as const;
