// What setup's step 3 must still know when it opens (B322): typed rows after Back, and what step 2 has
// to say. In the page's QueryClient, so a reload or the next person never gets it (B390).
import type { TradePackKey } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import type { LogoEnd } from "./business-steps";
import type { JobTypeRow } from "./job-types-steps";

export interface Kept {
  rows?: readonly JobTypeRow[];
  /** How step 2 left the picked logo. */
  logo?: LogoEnd;
  /** The trade the business was first saved with, when another was picked later. */
  savedPack?: TradePackKey | null;
}

const KEPT = ["setup", "kept"] as const;
const keyOf = (businessId: string) => [...KEPT, businessId];

export const keptOf = (client: QueryClient, businessId: string): Kept =>
  client.getQueryData<Kept>(keyOf(businessId)) ?? {};

export function keep(client: QueryClient, businessId: string, changes: Kept) {
  // No page reads it as a query, so the default would drop it after 5 minutes.
  client.setQueryDefaults(KEPT, { gcTime: Number.POSITIVE_INFINITY });
  client.setQueryData<Kept>(keyOf(businessId), { ...keptOf(client, businessId), ...changes });
}

export const dropKept = (client: QueryClient, businessId: string) =>
  client.removeQueries({ queryKey: keyOf(businessId) });
