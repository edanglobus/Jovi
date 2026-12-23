// The tech panel's reads and a job of theirs open in its place (B469).
import type { BusinessActions } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useBusinesses } from "../../auth";
import { type JobPanelView, useJobPanel } from "../../jobs";
import { moneySettleHref } from "../../money";
import { viewAllBusiness } from "../../ui";
import { teamKey } from "../api";
import type { BalancesView } from "../team";
import { type TechFacts, useTechFacts } from "./use-tech-facts";

export type TechJobView = {
  /** Balance and today's jobs, each as far as the person may see it. */
  facts: TechFacts;
  /** Money's confirm step for this tech; null when it can't be settled from here. */
  settleHref: string | null;
  job: JobPanelView;
  /** null: the tech shows. */
  openJobId: string | null;
  onOpenJob: (jobId: string) => void;
  onLeaveJob: () => void;
};

/** Money opens the first business it may show: a link to another one would open nothing. */
function settleHrefOf(
  businesses: BusinessActions,
  businessId: string | null,
  techId: string | null,
): string | null {
  if (businessId === null || techId === null) return null;
  if (!businesses[businessId]?.includes("settlement.manage")) return null;
  return viewAllBusiness(businesses, "balance.view_all") === businessId
    ? moneySettleHref(businessId, techId)
    : null;
}

export function useTechJob(
  businessId: string | null,
  techId: string | null,
  actions: readonly string[],
  balances: BalancesView,
): TechJobView {
  const queryClient = useQueryClient();
  const businesses = useBusinesses();
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  // Another tech, none, or another business (set during render): their job must not show.
  const person = techId && `${businessId} ${techId}`;
  const [shownPerson, setShownPerson] = useState(person);
  if (shownPerson !== person) {
    setShownPerson(person);
    setOpenJobId(null);
  }
  const facts = useTechFacts(businessId, techId, actions, balances);
  const today = facts.today?.state === "ready" ? facts.today : null;
  const job = useJobPanel({
    businessId,
    selectedId: openJobId,
    listed: today?.jobs.find((one) => one.id === openJobId),
    listedAt: today?.readAt ?? 0,
    timeZone: facts.timeZone,
  });
  return {
    facts,
    settleHref: settleHrefOf(businesses, businessId, techId),
    job,
    openJobId,
    onOpenJob: setOpenJobId,
    onLeaveJob: () => {
      if (openJobId === null) return;
      setOpenJobId(null);
      // The job may have changed the balance and what the tech holds.
      void queryClient.invalidateQueries({ queryKey: teamKey(businessId) });
    },
  };
}
