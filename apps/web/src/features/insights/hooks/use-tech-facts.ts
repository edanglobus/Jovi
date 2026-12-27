// What one tech's page shows beside the numbers (B460): the business's name, the tech's phone, if they
// are the owner, and the balance. Each is its own ask; one that fails or isn't theirs to see just doesn't show.
import { type BusinessActions, isUuid } from "@jovi/shared";
import { useUserId } from "../../auth";
import { readBalances, readBusinessName, readMembers } from "../api";
import { showsInMoney } from "../insights";
import { useRead } from "./use-read";

export type TechFacts = {
  businessName: string | null;
  /** To call them; null on one's own page (B882). */
  phone: string | null;
  /** undefined: the team is still being read or can't be. Not theirs to see: false, as any tech. */
  isOwner: boolean | undefined;
  /** Below 0: the tech owes the business. null: even, unknown or not theirs to see. */
  balanceCents: number | null;
};

export function useTechFacts(
  businesses: BusinessActions,
  shownBusinessId: string | null,
  techId: string,
): TechFacts {
  const userId = useUserId();
  // An id that is no id is not found: nothing to ask.
  const businessId = isUuid(techId) ? shownBusinessId : null;
  const actions = businessId ? (businesses[businessId] ?? []) : [];
  const name = useRead({
    queryKey: ["insights", "business-name", businessId],
    queryFn: async () => ({ name: await readBusinessName(businessId as string) }),
    enabled: businessId !== null,
  });
  const canReadTeam = actions.includes("team.manage");
  const members = useRead({
    queryKey: ["insights", "members", businessId],
    queryFn: () => readMembers({ businessId: businessId as string }),
    enabled: canReadTeam,
  });
  const balances = useRead({
    queryKey: ["insights", "balances", businessId],
    queryFn: () => readBalances({ businessId: businessId as string }),
    enabled: showsInMoney(businesses, businessId),
  });
  // After a failed reload the held answer may be old or no longer theirs to see.
  const team = members.errorCode === null ? members.data : undefined;
  const member = team?.find((one) => one.userId === techId);
  const isOwner = canReadTeam ? team && member?.roleKey === "owner" : false;
  const balance =
    balances.errorCode !== null
      ? null
      : balances.data?.find((one) => one.techId === techId)?.balanceCents;
  return {
    businessName: name.data?.name ?? null,
    phone: techId === userId ? null : (member?.phone ?? null),
    isOwner,
    balanceCents: balance || null,
  };
}
