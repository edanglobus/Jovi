// Where New job lives (Expo Router), so other features link to it without knowing its path.
// Spec: agent-os/specs/2026-12-15-0715-new-job-prefill
import type { UnfinishedJob } from "./draft-store";

/**
 * New job in one business: from Insights (B461), or from a customer card (B84) with the customer's phone,
 * name and address, or from Find with what was typed (B958).
 */
export const newJobRoute = (
  businessId: string,
  customer?: { phone: string | null; name: string | null; lastAddress: string | null },
) =>
  ({
    pathname: "/new-job",
    params: {
      businessId,
      phone: customer?.phone ?? undefined,
      name: customer?.name ?? undefined,
      address: customer?.lastAddress ?? undefined,
    },
  }) as const;

/** A job not finished (B858), put aside or closed half typed: New job opens empty unless it is told which (B956). */
export const unfinishedJobRoute = ({ businessId, draft }: UnfinishedJob) =>
  ({
    pathname: "/new-job",
    params: { businessId, draftId: draft.id },
  }) as const;
