// What a setup step must still know when it opens (B322, B472): what was typed there before Back, and
// what step 2 has to say. In the page's QueryClient, so a reload or the next person never gets it (B390).
import type { TradePackKey } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import type { InviteForm } from "../ui";
import type { LogoEnd } from "./business-steps";
import type { JobTypeRow } from "./job-types-steps";

/** Step 4's answers. */
export interface TechsAnswer {
  /** null: not picked in this visit, so the saved answer shows. */
  isAlone: boolean | null;
  /** The share as typed; null: nothing typed over the saved one. */
  typed: string | null;
}

export interface Kept {
  rows?: readonly JobTypeRow[] | undefined;
  /** How step 2 left the picked logo. */
  logo?: LogoEnd | undefined;
  /** The trade the business was first saved with, when another was picked later. */
  savedPack?: TradePackKey | null | undefined;
  techs?: TechsAnswer | undefined;
  /** Works alone, so step 6 goes back past the invite. */
  skippedInvite?: boolean | undefined;
  /** Never the join link. */
  invite?: InviteForm | undefined;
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
