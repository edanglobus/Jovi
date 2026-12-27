// Where New job lives (Expo Router), so other features link to it without knowing its path.
// Spec: agent-os/specs/2026-12-15-0715-new-job-prefill
import type { UnfinishedJob } from "./draft-store";

/**
 * New job in one business: from Insights (B461), or from a customer card (B84) with the customer's phone,
 * name and address.
 */
export const newJobRoute = (
  businessId: string,
  customer?: { phone: string; name: string | null; lastAddress: string | null },
) =>
  ({
    pathname: "/new-job",
    params: {
      businessId,
      phone: customer?.phone,
      name: customer?.name ?? undefined,
      address: customer?.lastAddress ?? undefined,
    },
  }) as const;

/** A job not finished (B858): `draft.id` for one put aside, else the business's own draft opens by itself. */
export const unfinishedJobRoute = ({ businessId, draft, isAside }: UnfinishedJob) =>
  ({
    pathname: "/new-job",
    params: { businessId, draftId: isAside ? draft.id : undefined },
  }) as const;
