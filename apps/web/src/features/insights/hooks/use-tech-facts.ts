// What one tech's page shows beside the numbers (B460): the business's name, the tech's phone and
// balance. Each is its own ask; one that fails or isn't theirs to see just doesn't show.
import { type BusinessActions, isUuid } from "@jovi/shared";
import { readBalances, readBusinessName, readMembers } from "../api";
import { showsInMoney } from "../insights";
import { useRead } from "./use-read";

export type TechFacts = {
  businessName: string | null;
  phone: string | null;
  /** Below 0: the tech owes the business. null: even, unknown or not theirs to see. */
  balanceCents: number | null;
};

export function useTechFacts(
  businesses: BusinessActions,
  shownBusinessId: string | null,
  techId: string,
): TechFacts {
  // An id that is no id is not found: nothing to ask.
  const businessId = isUuid(techId) ? shownBusinessId : null;
  const actions = businessId ? (businesses[businessId] ?? []) : [];
  const name = useRead({
    queryKey: ["insights", "business-name", businessId],
    queryFn: async () => ({ name: await readBusinessName(businessId as string) }),
    enabled: businessId !== null,
  });
  const members = useRead({
    queryKey: ["insights", "members", businessId],
    queryFn: () => readMembers({ businessId: businessId as string }),
    enabled: actions.includes("team.manage"),
  });
  const balances = useRead({
    queryKey: ["insights", "balances", businessId],
    queryFn: () => readBalances({ businessId: businessId as string }),
    enabled: showsInMoney(businesses, businessId),
  });
  // After a failed reload the held answer may be old or no longer theirs to see.
  const phone =
    members.errorCode !== null
      ? null
      : members.data?.find((member) => member.userId === techId)?.phone;
  const balance =
    balances.errorCode !== null
      ? null
      : balances.data?.find((one) => one.techId === techId)?.balanceCents;
  return {
    businessName: name.data?.name ?? null,
    phone: phone ?? null,
    balanceCents: balance || null,
  };
}
